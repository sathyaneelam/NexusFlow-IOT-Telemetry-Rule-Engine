const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert");
const mongoose = require("mongoose");
const app = require("../src/app");
const Telemetry = require("../src/models/Telemetry");
const telemetryService = require("../src/services/telemetryService");

describe("Day 13: Data Retention, Cleanup & CSV/JSON Export APIs", () => {
  let server;
  let baseUrl;
  let originalFind;
  let originalDeleteMany;
  let capturedDeleteQueries = [];

  before((_, done) => {
    originalFind = Telemetry.find;
    originalDeleteMany = Telemetry.deleteMany;
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  after((_, done) => {
    Telemetry.find = originalFind;
    Telemetry.deleteMany = originalDeleteMany;
    server.close(done);
  });

  beforeEach(() => {
    capturedDeleteQueries = [];
  });

  test("formatTelemetryCsv outputs dynamic sorted columns with safe escaping", () => {
    const csv = telemetryService.formatTelemetryCsv([
      {
        id: "id-1",
        deviceId: "dev,01",
        sensorId: "=SUM(1,2)",
        timestamp: "2026-12-14T10:00:00.000Z",
        measurements: { temperature: -4.5, humidity: 60 },
      },
      {
        id: "id-2",
        deviceId: "dev-02",
        sensorId: 'sens"2',
        timestamp: "2026-12-14T10:01:00.000Z",
        measurements: { temperature: 22.1, pressure: 1012 },
      },
    ]);

    const lines = csv.split("\n");
    assert.strictEqual(lines.length, 3);
    assert.strictEqual(lines[0], "id,deviceId,sensorId,timestamp,humidity,pressure,temperature");
    assert.ok(lines[1].includes('"dev,01"'));
    assert.ok(lines[1].includes("'=SUM(1,2)"));
    assert.ok(lines[1].includes("-4.5"));
    assert.ok(lines[2].includes('"sens""2"'));

    const emptyCsv = telemetryService.formatTelemetryCsv([]);
    assert.strictEqual(emptyCsv, "id,deviceId,sensorId,timestamp");
  });

  test("GET /api/telemetry/export streams RFC-4180 CSV attachment and supports JSON export", async () => {
    Telemetry.find = () => ({
      sort: () => ({
        limit: () => ({
          lean: async () => [
            {
              _id: new mongoose.Types.ObjectId("674000000000000000000001"),
              metadata: { deviceId: "dev-01", sensorId: "temp-01" },
              timestamp: new Date("2026-12-14T10:00:00.000Z"),
              measurements: { temperature: 26.5 },
            },
          ],
        }),
      }),
    });

    const csvRes = await fetch(`${baseUrl}/api/telemetry/export?format=csv&deviceId=dev-01`);
    assert.strictEqual(csvRes.status, 200);
    assert.ok(csvRes.headers.get("content-type").includes("text/csv"));
    assert.ok(csvRes.headers.get("content-disposition").includes("telemetry-export.csv"));
    const csvText = await csvRes.text();
    assert.ok(csvText.startsWith("id,deviceId,sensorId,timestamp,temperature"));
    assert.ok(csvText.includes("674000000000000000000001,dev-01,temp-01"));

    const jsonRes = await fetch(`${baseUrl}/api/telemetry/export?format=json`);
    assert.strictEqual(jsonRes.status, 200);
    const jsonBody = await jsonRes.json();
    assert.strictEqual(jsonBody.success, true);
    assert.strictEqual(jsonBody.count, 1);
    assert.strictEqual(jsonBody.data[0].measurements.temperature, 26.5);

    const badRes = await fetch(`${baseUrl}/api/telemetry/export?format=xml`);
    assert.strictEqual(badRes.status, 400);
  });

  test("DELETE /api/telemetry/cleanup enforces retention cutoff validation", async () => {
    Telemetry.deleteMany = async () => ({ deletedCount: 0 });

    const missingCutoff = await fetch(`${baseUrl}/api/telemetry/cleanup`, {
      method: "DELETE",
    });
    assert.strictEqual(missingCutoff.status, 400);

    const invalidDate = await fetch(
      `${baseUrl}/api/telemetry/cleanup?beforeDate=not-a-date`,
      { method: "DELETE" }
    );
    assert.strictEqual(invalidDate.status, 400);

    const invalidDays = await fetch(
      `${baseUrl}/api/telemetry/cleanup?retentionDays=-5`,
      { method: "DELETE" }
    );
    assert.strictEqual(invalidDays.status, 400);
  });

  test("DELETE /api/telemetry/cleanup purges records before cutoff with optional filters", async () => {
    Telemetry.deleteMany = async (query) => {
      capturedDeleteQueries.push(query);
      return { deletedCount: 42 };
    };

    const res = await fetch(
      `${baseUrl}/api/telemetry/cleanup?beforeDate=2026-11-01T00:00:00.000Z&deviceId=gw-01`,
      { method: "DELETE" }
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.success, true);
    assert.strictEqual(body.deletedCount, 42);
    assert.strictEqual(body.cutoffDate, "2026-11-01T00:00:00.000Z");
    assert.strictEqual(body.filters.deviceId, "gw-01");

    assert.strictEqual(capturedDeleteQueries.length, 1);
    assert.strictEqual(capturedDeleteQueries[0]["metadata.deviceId"], "gw-01");
    assert.ok(capturedDeleteQueries[0].timestamp.$lt instanceof Date);

    const daysRes = await fetch(
      `${baseUrl}/api/telemetry/cleanup?retentionDays=30`,
      { method: "DELETE" }
    );
    assert.strictEqual(daysRes.status, 200);
    assert.strictEqual(capturedDeleteQueries.length, 2);
  });

  test("DELETE /api/telemetry/:sensorId deletes records for a specific sensor", async () => {
    Telemetry.deleteMany = async (query) => {
      capturedDeleteQueries.push(query);
      return { deletedCount: 15 };
    };

    const res = await fetch(`${baseUrl}/api/telemetry/decommissioned-sensor-09`, {
      method: "DELETE",
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.success, true);
    assert.strictEqual(body.sensorId, "decommissioned-sensor-09");
    assert.strictEqual(body.deletedCount, 15);
    assert.strictEqual(
      capturedDeleteQueries[0]["metadata.sensorId"],
      "decommissioned-sensor-09"
    );
  });

  test("Telemetry schema leaves expireAfterSeconds undefined when TELEMETRY_TTL_SECONDS is unset", () => {
    assert.strictEqual(Telemetry.schema.options.expireAfterSeconds, undefined);
  });
});
