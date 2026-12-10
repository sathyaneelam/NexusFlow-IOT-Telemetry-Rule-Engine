const { test, describe, before, after, beforeEach } = require("node:test");
const assert = require("node:assert");
const app = require("../src/app");
const Telemetry = require("../src/models/Telemetry");

describe("Day 11: Time-Series Aggregation & Sensor Analytics APIs", () => {
  let server;
  let baseUrl;
  let originalAggregate;
  let capturedPipelines = [];

  before((_, done) => {
    originalAggregate = Telemetry.aggregate;
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  after((_, done) => {
    Telemetry.aggregate = originalAggregate;
    server.close(done);
  });

  beforeEach(() => {
    capturedPipelines = [];
  });

  test("GET /api/telemetry/stats returns aggregated metrics and summary", async () => {
    Telemetry.aggregate = async (pipeline) => {
      capturedPipelines.push(pipeline);
      return [
        {
          _id: "humidity",
          min: 40.2,
          max: 68.5,
          avg: 54.333333,
          count: 10,
          firstTimestamp: new Date("2026-12-10T08:00:00.000Z"),
          lastTimestamp: new Date("2026-12-10T10:00:00.000Z"),
        },
        {
          _id: "temperature",
          min: 22.1,
          max: 39.4,
          avg: 30.125,
          count: 12,
          firstTimestamp: new Date("2026-12-10T07:30:00.000Z"),
          lastTimestamp: new Date("2026-12-10T10:15:00.000Z"),
        },
      ];
    };

    const res = await fetch(
      `${baseUrl}/api/telemetry/stats?deviceId=dev-01&startDate=2026-12-10T07:00:00.000Z`
    );
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.success, true);
    assert.strictEqual(body.summary.totalMetrics, 2);
    assert.strictEqual(body.summary.totalReadings, 12);
    assert.strictEqual(body.summary.firstTimestamp, "2026-12-10T07:30:00.000Z");
    assert.strictEqual(body.summary.lastTimestamp, "2026-12-10T10:15:00.000Z");

    assert.strictEqual(body.metrics.humidity.min, 40.2);
    assert.strictEqual(body.metrics.humidity.avg, 54.3333);
    assert.strictEqual(body.metrics.temperature.max, 39.4);

    // Confirm $match stage captured deviceId & timestamp filter
    assert.strictEqual(capturedPipelines.length, 1);
    const matchStage = capturedPipelines[0][0].$match;
    assert.strictEqual(matchStage["metadata.deviceId"], "dev-01");
    assert.ok(matchStage.timestamp.$gte instanceof Date);
  });

  test("GET /api/telemetry/stats supports time-bucketed rollups via interval parameter", async () => {
    Telemetry.aggregate = async (pipeline) => {
      capturedPipelines.push(pipeline);
      return [
        {
          _id: {
            bucket: new Date("2026-12-10T09:00:00.000Z"),
            metric: "temperature",
          },
          min: 24.0,
          max: 29.5,
          avg: 26.75,
          count: 4,
        },
        {
          _id: {
            bucket: new Date("2026-12-10T10:00:00.000Z"),
            metric: "temperature",
          },
          min: 30.0,
          max: 35.0,
          avg: 32.5,
          count: 2,
        },
      ];
    };

    const res = await fetch(`${baseUrl}/api/telemetry/stats?interval=hour`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.success, true);
    assert.strictEqual(body.interval, "hour");
    assert.strictEqual(body.buckets.length, 2);
    assert.strictEqual(body.buckets[0].timestamp, "2026-12-10T09:00:00.000Z");
    assert.strictEqual(body.buckets[0].metrics.temperature.avg, 26.75);
    assert.strictEqual(body.buckets[1].metrics.temperature.count, 2);

    // Ensure $dateTrunc group stage was generated with unit: 'hour'
    const groupStage = capturedPipelines[0].find((s) => s.$group);
    assert.strictEqual(groupStage.$group._id.bucket.$dateTrunc.unit, "hour");
  });

  test("GET /api/telemetry/stats rejects unsupported interval with 400", async () => {
    Telemetry.aggregate = async () => [];

    const res = await fetch(`${baseUrl}/api/telemetry/stats?interval=year`);
    assert.strictEqual(res.status, 400);
    const body = await res.json();
    assert.strictEqual(body.success, false);
    assert.strictEqual(body.error, "ValidationError");
  });

  test("GET /api/telemetry/stats handles empty dataset cleanly", async () => {
    Telemetry.aggregate = async () => [];

    const res = await fetch(`${baseUrl}/api/telemetry/stats`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.summary.totalMetrics, 0);
    assert.strictEqual(body.summary.totalReadings, 0);
    assert.strictEqual(body.summary.firstTimestamp, null);
    assert.deepStrictEqual(body.metrics, {});
  });

  test("GET /api/telemetry/:sensorId/stats scopes aggregation to requested sensorId", async () => {
    Telemetry.aggregate = async (pipeline) => {
      capturedPipelines.push(pipeline);
      return [
        {
          _id: "pressure",
          min: 1008.1,
          max: 1015.6,
          avg: 1012.345,
          count: 5,
          firstTimestamp: new Date("2026-12-10T09:00:00.000Z"),
          lastTimestamp: new Date("2026-12-10T09:30:00.000Z"),
        },
      ];
    };

    const res = await fetch(`${baseUrl}/api/telemetry/baro-sensor-07/stats`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.success, true);
    assert.strictEqual(body.sensorId, "baro-sensor-07");
    assert.strictEqual(body.metrics.pressure.max, 1015.6);

    const matchStage = capturedPipelines[0][0].$match;
    assert.strictEqual(matchStage["metadata.sensorId"], "baro-sensor-07");
  });

  test("GET /api/telemetry/devices returns active device/sensor inventory summary", async () => {
    Telemetry.aggregate = async (pipeline) => {
      capturedPipelines.push(pipeline);
      return [
        {
          _id: { deviceId: "gw-alpha", sensorId: "temp-01" },
          readingCount: 42,
          firstSeen: new Date("2026-12-09T00:00:00.000Z"),
          lastSeen: new Date("2026-12-10T12:00:00.000Z"),
          latestMeasurements: new Map([["temperature", 31.5]]),
        },
        {
          _id: { deviceId: "gw-alpha", sensorId: "humid-01" },
          readingCount: 40,
          firstSeen: new Date("2026-12-09T00:05:00.000Z"),
          lastSeen: new Date("2026-12-10T12:00:00.000Z"),
          latestMeasurements: { humidity: 58.2 },
        },
      ];
    };

    const res = await fetch(`${baseUrl}/api/telemetry/devices?deviceId=gw-alpha`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.success, true);
    assert.strictEqual(body.count, 2);
    assert.strictEqual(body.devices[0].deviceId, "gw-alpha");
    assert.strictEqual(body.devices[0].sensorId, "temp-01");
    assert.strictEqual(body.devices[0].readingCount, 42);
    assert.strictEqual(body.devices[0].latestMeasurements.temperature, 31.5);
    assert.strictEqual(body.devices[1].latestMeasurements.humidity, 58.2);

    const matchStage = capturedPipelines[0][0].$match;
    assert.strictEqual(matchStage["metadata.deviceId"], "gw-alpha");
  });
});
