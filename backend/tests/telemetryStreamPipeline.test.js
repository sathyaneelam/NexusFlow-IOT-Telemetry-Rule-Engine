const { test, describe, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert");
const telemetryStream = require("../src/services/telemetryStream");

describe("Day 10: RxJS Stream Processing Pipeline Operators", () => {
  beforeEach(() => {
    telemetryStream.resetStream();
  });

  afterEach(() => {
    telemetryStream.resetStream();
  });

  test("getBufferedStream flushes when maxBufferSize is reached and ignores empty intervals", async () => {
    const batches = [];
    const sub = telemetryStream
      .getBufferedStream({ timeSpanMs: 40, maxBufferSize: 2 })
      .subscribe((batch) => {
        batches.push(batch);
      });

    // Publish 3 events rapidly -> should emit batch of 2 immediately, then batch of 1 after ~40ms
    telemetryStream.publishTelemetry({
      deviceId: "dev-1",
      sensorId: "sens-1",
      measurements: { temperature: 20 },
    });
    telemetryStream.publishTelemetry({
      deviceId: "dev-1",
      sensorId: "sens-1",
      measurements: { temperature: 21 },
    });
    telemetryStream.publishTelemetry({
      deviceId: "dev-1",
      sensorId: "sens-1",
      measurements: { temperature: 22 },
    });

    await new Promise((resolve) => setTimeout(resolve, 90));
    sub.unsubscribe();

    assert.strictEqual(batches.length, 2);
    assert.strictEqual(batches[0].length, 2);
    assert.strictEqual(batches[1].length, 1);
    assert.strictEqual(batches[1][0].measurements.temperature, 22);
  });

  test("getThrottledSensorStream rate-limits burst events per sensor while isolating other sensors", async () => {
    const receivedTarget = [];
    const sub = telemetryStream
      .getThrottledSensorStream("throttled-temp", 60, { leading: true, trailing: true })
      .subscribe((ev) => {
        receivedTarget.push(ev);
      });

    // Noise from another sensor should not affect target sensor throttle window
    telemetryStream.publishTelemetry({
      deviceId: "dev-2",
      sensorId: "other-sensor",
      measurements: { temperature: 99 },
    });

    // Burst of 3 readings on target sensor inside 60ms window
    telemetryStream.publishTelemetry({
      deviceId: "dev-1",
      sensorId: "throttled-temp",
      measurements: { temperature: 10 },
    });
    telemetryStream.publishTelemetry({
      deviceId: "dev-1",
      sensorId: "throttled-temp",
      measurements: { temperature: 20 },
    });
    telemetryStream.publishTelemetry({
      deviceId: "dev-1",
      sensorId: "throttled-temp",
      measurements: { temperature: 30 },
    });

    // Leading event (10) arrives synchronously
    assert.strictEqual(receivedTarget.length, 1);
    assert.strictEqual(receivedTarget[0].measurements.temperature, 10);

    // Wait past throttle window for trailing event (30)
    await new Promise((resolve) => setTimeout(resolve, 90));
    sub.unsubscribe();

    assert.strictEqual(receivedTarget.length, 2);
    assert.strictEqual(receivedTarget[1].measurements.temperature, 30);
  });

  test("getMetricWindowStatsStream computes sliding min, max, avg, and latest statistics", () => {
    const statsList = [];
    const sub = telemetryStream
      .getMetricWindowStatsStream("win-sensor", "temperature", 3)
      .subscribe((stats) => {
        statsList.push(stats);
      });

    // Publish reading missing target metric (should be ignored)
    telemetryStream.publishTelemetry({
      deviceId: "dev-1",
      sensorId: "win-sensor",
      measurements: { humidity: 50 },
    });

    // Publish 4 readings -> window size 3 should emit 2 rolling stats: [10, 20, 30] and [20, 30, 40]
    [10, 20, 30, 40].forEach((val) => {
      telemetryStream.publishTelemetry({
        deviceId: "dev-1",
        sensorId: "win-sensor",
        measurements: { temperature: val },
      });
    });

    // Trigger stream completion before sub teardown to confirm partial trailing windows are filtered out
    telemetryStream.resetStream();
    sub.unsubscribe();

    assert.strictEqual(statsList.length, 2);

    assert.strictEqual(statsList[0].windowSize, 3);
    assert.strictEqual(statsList[0].min, 10);
    assert.strictEqual(statsList[0].max, 30);
    assert.strictEqual(statsList[0].avg, 20);
    assert.strictEqual(statsList[0].latest, 30);

    assert.strictEqual(statsList[1].min, 20);
    assert.strictEqual(statsList[1].max, 40);
    assert.strictEqual(statsList[1].avg, 30);
    assert.strictEqual(statsList[1].latest, 40);
  });

  test("getStreamStats tracks totalPublished, totalBulkCalls, and activeSubscribers", () => {
    const initial = telemetryStream.getStreamStats();
    assert.deepStrictEqual(initial, {
      totalPublished: 0,
      totalBulkCalls: 0,
      activeSubscribers: 0,
    });

    const sub = telemetryStream.getTelemetryStream().subscribe(() => {});

    telemetryStream.publishTelemetry({
      deviceId: "dev-1",
      sensorId: "sens-1",
      measurements: { temp: 25 },
    });

    telemetryStream.publishBulkTelemetry([
      { deviceId: "dev-1", sensorId: "sens-1", measurements: { temp: 26 } },
      { deviceId: "dev-1", sensorId: "sens-2", measurements: { temp: 27 } },
    ]);

    const after = telemetryStream.getStreamStats();
    assert.strictEqual(after.totalPublished, 3);
    assert.strictEqual(after.totalBulkCalls, 1);
    assert.strictEqual(after.activeSubscribers, 1);

    sub.unsubscribe();
    telemetryStream.resetStream();

    assert.deepStrictEqual(telemetryStream.getStreamStats(), {
      totalPublished: 0,
      totalBulkCalls: 0,
      activeSubscribers: 0,
    });
  });
});
