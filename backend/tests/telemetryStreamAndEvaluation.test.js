const { test, describe, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert");
const mongoose = require("mongoose");
const app = require("../src/app");
const Telemetry = require("../src/models/Telemetry");
const telemetryStream = require("../src/services/telemetryStream");
const {
  NORMAL,
  ABNORMAL,
  evaluateMeasurements,
} = require("../src/utils/thresholdEvaluator");

describe("Day 12: Rule-Threshold Evaluation & SSE Live Streaming", () => {
  let server;
  let baseUrl;
  let originalFindOne;

  before((_, done) => {
    originalFindOne = Telemetry.findOne;
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  after((_, done) => {
    Telemetry.findOne = originalFindOne;
    telemetryStream.resetStream();
    server.close(done);
  });

  beforeEach(() => {
    telemetryStream.resetStream();
  });

  afterEach(() => {
    telemetryStream.resetStream();
  });

  test("evaluateMeasurements returns NORMAL within default bounds including exact limits", () => {
    const res = evaluateMeasurements({ temperature: 50.0, humidity: 30.0, pressure: 1013 });
    assert.strictEqual(res.status, NORMAL);
    assert.strictEqual(res.normal, true);
    assert.strictEqual(res.evaluatedCount, 2);
    assert.strictEqual(res.breaches.length, 0);
    assert.strictEqual(res.results.temperature.reason, "within configured threshold");
    assert.strictEqual(res.results.humidity.status, NORMAL);
  });

  test("evaluateMeasurements flags ABNORMAL breaches for out-of-range and invalid values", () => {
    const res = evaluateMeasurements({ temperature: 65.2, humidity: 15.0 });
    assert.strictEqual(res.status, ABNORMAL);
    assert.strictEqual(res.normal, false);
    assert.strictEqual(res.breaches.length, 2);
    assert.strictEqual(res.results.temperature.reason, "above maximum threshold");
    assert.strictEqual(res.results.humidity.reason, "below minimum threshold");

    const invalid = evaluateMeasurements({ temperature: NaN });
    assert.strictEqual(invalid.status, ABNORMAL);
    assert.strictEqual(invalid.results.temperature.reason, "invalid numeric value");
  });

  test("GET /api/telemetry/:sensorId/evaluate evaluates latest reading and supports custom bounds", async () => {
    Telemetry.findOne = () => ({
      sort: () => ({
        lean: async () => ({
          _id: new mongoose.Types.ObjectId(),
          metadata: { deviceId: "dev-01", sensorId: "temp-01" },
          timestamp: new Date("2026-12-12T10:00:00.000Z"),
          measurements: { temperature: 36.5, humidity: 55.0 },
        }),
      }),
    });

    // Normal under defaults (0..50)
    const defaultRes = await fetch(`${baseUrl}/api/telemetry/temp-01/evaluate`);
    assert.strictEqual(defaultRes.status, 200);
    const defaultBody = await defaultRes.json();
    assert.strictEqual(defaultBody.success, true);
    assert.strictEqual(defaultBody.evaluation.status, NORMAL);

    // Abnormal when custom upper bound tempMax=30 is applied
    const customRes = await fetch(
      `${baseUrl}/api/telemetry/temp-01/evaluate?tempMin=10&tempMax=30`
    );
    assert.strictEqual(customRes.status, 200);
    const customBody = await customRes.json();
    assert.strictEqual(customBody.evaluation.status, ABNORMAL);
    assert.strictEqual(customBody.evaluation.breaches[0].metric, "temperature");
  });

  test("GET /api/telemetry/:sensorId/evaluate rejects invalid query bounds and handles 404", async () => {
    const badNumRes = await fetch(`${baseUrl}/api/telemetry/temp-01/evaluate?tempMin=abc`);
    assert.strictEqual(badNumRes.status, 400);

    const invertedRes = await fetch(
      `${baseUrl}/api/telemetry/temp-01/evaluate?tempMin=40&tempMax=10`
    );
    assert.strictEqual(invertedRes.status, 400);

    Telemetry.findOne = () => ({
      sort: () => ({ lean: async () => null }),
    });
    const missingRes = await fetch(`${baseUrl}/api/telemetry/unknown-sensor/evaluate`);
    assert.strictEqual(missingRes.status, 404);
  });

  test("GET /api/telemetry/stream/stats exposes live RxJS stream counters", async () => {
    telemetryStream.publishTelemetry({
      deviceId: "dev-1",
      sensorId: "sens-1",
      measurements: { temperature: 24 },
    });

    const res = await fetch(`${baseUrl}/api/telemetry/stream/stats`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.totalPublished, 1);
    assert.strictEqual(body.totalBulkCalls, 0);
    assert.strictEqual(body.activeSubscribers, 0);
  });

  test("GET /api/telemetry/stream delivers filtered SSE frames and unsubscribes on disconnect", async () => {
    const controller = new AbortController();
    const res = await fetch(`${baseUrl}/api/telemetry/stream?sensorId=live-sens`, {
      signal: controller.signal,
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.headers.get("content-type").includes("text/event-stream"));

    const reader = res.body.getReader();
    const decoder = new TextDecoder();

    // Read initial connected event
    const firstChunk = await reader.read();
    const connectedText = decoder.decode(firstChunk.value);
    assert.ok(connectedText.includes("event: connected"));
    assert.strictEqual(telemetryStream.getSubscriberCount(), 1);

    // Other sensor should be filtered out; matching sensor should stream
    telemetryStream.publishTelemetry({
      deviceId: "dev-other",
      sensorId: "other-sens",
      measurements: { temperature: 20 },
    });
    telemetryStream.publishTelemetry({
      deviceId: "dev-live",
      sensorId: "live-sens",
      measurements: { temperature: 44.5 },
    });

    const nextChunk = await reader.read();
    const telemetryText = decoder.decode(nextChunk.value);
    assert.ok(telemetryText.includes("event: telemetry"));
    assert.ok(telemetryText.includes('"sensorId":"live-sens"'));
    assert.ok(telemetryText.includes("44.5"));

    controller.abort();
    await new Promise((r) => setTimeout(r, 40));
    assert.strictEqual(telemetryStream.getSubscriberCount(), 0);
  });

  test("GET /api/telemetry/stream?alertsOnly=true streams only threshold breaches and validates threshold", async () => {
    const badRes = await fetch(
      `${baseUrl}/api/telemetry/stream?alertsOnly=true&threshold=notanumber`
    );
    assert.strictEqual(badRes.status, 400);

    const controller = new AbortController();
    const res = await fetch(
      `${baseUrl}/api/telemetry/stream?alertsOnly=true&metric=temperature&threshold=50&operator=>`,
      { signal: controller.signal }
    );
    assert.strictEqual(res.status, 200);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    await reader.read(); // connected frame

    // Normal value should not emit alert
    telemetryStream.publishTelemetry({
      deviceId: "dev-1",
      sensorId: "boiler-1",
      measurements: { temperature: 42 },
    });
    // Breaching value should emit alert frame
    telemetryStream.publishTelemetry({
      deviceId: "dev-1",
      sensorId: "boiler-1",
      measurements: { temperature: 68.1 },
    });

    const alertChunk = await reader.read();
    const alertText = decoder.decode(alertChunk.value);
    assert.ok(alertText.includes("event: alert"));
    assert.ok(alertText.includes("68.1"));

    controller.abort();
    await new Promise((r) => setTimeout(r, 40));
  });
});
