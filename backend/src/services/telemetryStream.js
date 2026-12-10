const { Subject } = require("rxjs");
const {
  filter,
  map,
  bufferTime,
  bufferCount,
  throttleTime,
} = require("rxjs/operators");

/**
 * Normalizes a telemetry document or payload into a standard event schema.
 *
 * @param {object} item - Raw or formatted telemetry item
 * @returns {object|null} Normalized telemetry event
 */
const normalizeTelemetryEvent = (item) => {
  if (!item || typeof item !== "object") return null;

  const deviceId = item.metadata ? item.metadata.deviceId : item.deviceId;
  const sensorId = item.metadata ? item.metadata.sensorId : item.sensorId;

  if (!deviceId || !sensorId) return null;

  let measurements = item.measurements || {};
  if (measurements instanceof Map) {
    measurements = Object.fromEntries(measurements);
  } else if (typeof measurements !== "object") {
    measurements = {};
  }

  const timestamp = item.timestamp
    ? item.timestamp instanceof Date
      ? item.timestamp.toISOString()
      : String(item.timestamp)
    : new Date().toISOString();

  return {
    id: item.id || (item._id ? item._id.toString() : undefined),
    deviceId: String(deviceId).trim(),
    sensorId: String(sensorId).trim(),
    timestamp,
    measurements,
  };
};

// Global singleton reactive stream subject and telemetry stream metrics
let telemetrySubject$ = new Subject();
let streamStats = {
  totalPublished: 0,
  totalBulkCalls: 0,
};

/**
 * Publishes a single telemetry reading to the reactive RxJS event stream.
 *
 * @param {object} reading - Raw or formatted telemetry object
 * @returns {object|null} Emitted telemetry event or null if invalid
 */
const publishTelemetry = (reading) => {
  const event = normalizeTelemetryEvent(reading);
  if (!event) return null;

  streamStats.totalPublished += 1;
  telemetrySubject$.next(event);
  return event;
};

/**
 * Publishes an array of telemetry readings sequentially to the reactive stream.
 *
 * @param {Array<object>} readings - Array of telemetry objects
 * @returns {number} Number of successfully emitted events
 */
const publishBulkTelemetry = (readings) => {
  if (!Array.isArray(readings)) return 0;

  streamStats.totalBulkCalls += 1;
  let publishedCount = 0;
  for (const reading of readings) {
    const event = publishTelemetry(reading);
    if (event) publishedCount++;
  }
  return publishedCount;
};

/**
 * Exposes the global telemetry stream observable.
 *
 * @returns {Observable<object>} Observable emitting all live telemetry events
 */
const getTelemetryStream = () => {
  return telemetrySubject$.asObservable();
};

/**
 * Filters the telemetry stream for a specific sensor.
 *
 * @param {string} sensorId - Target sensor identifier
 * @returns {Observable<object>} Filtered Observable
 */
const getSensorStream = (sensorId) => {
  const target = String(sensorId).trim();
  return telemetrySubject$.asObservable().pipe(
    filter((event) => event.sensorId === target)
  );
};

/**
 * Filters the telemetry stream for a specific device.
 *
 * @param {string} deviceId - Target device identifier
 * @returns {Observable<object>} Filtered Observable
 */
const getDeviceStream = (deviceId) => {
  const target = String(deviceId).trim();
  return telemetrySubject$.asObservable().pipe(
    filter((event) => event.deviceId === target)
  );
};

/**
 * Creates a reactive stream that emits breach events when a measurement
 * violates a specified threshold rule.
 *
 * @param {string} metric - Measurement field key (e.g. 'temperature', 'humidity')
 * @param {number} threshold - Numerical threshold value
 * @param {string} [operator='>'] - Comparison operator ('>', '>=', '<', '<=', '==')
 * @returns {Observable<object>} Stream of breach alert objects
 */
const getMetricThresholdStream = (metric, threshold, operator = ">") => {
  const targetMetric = String(metric).trim();
  const targetThreshold = Number(threshold);

  return telemetrySubject$.asObservable().pipe(
    filter((event) => {
      if (!event.measurements || event.measurements[targetMetric] === undefined) {
        return false;
      }
      const val = Number(event.measurements[targetMetric]);
      if (isNaN(val)) return false;

      switch (operator) {
        case ">":
          return val > targetThreshold;
        case ">=":
          return val >= targetThreshold;
        case "<":
          return val < targetThreshold;
        case "<=":
          return val <= targetThreshold;
        case "==":
        case "===":
          return val === targetThreshold;
        default:
          return val > targetThreshold;
      }
    }),
    map((event) => ({
      ...event,
      breach: {
        metric: targetMetric,
        value: Number(event.measurements[targetMetric]),
        threshold: targetThreshold,
        operator,
        breachedAt: new Date().toISOString(),
      },
    }))
  );
};

/**
 * Creates a buffered micro-batch stream using time window and max batch size thresholds.
 * Empty windows are suppressed so downstream consumers only receive populated batches.
 *
 * @param {object} [options]
 * @param {number} [options.timeSpanMs=1000] - Maximum buffering interval in milliseconds
 * @param {number} [options.maxBufferSize=100] - Flush immediately once this many events arrive
 * @returns {Observable<Array<object>>}
 */
const getBufferedStream = (options = {}) => {
  const timeSpan = Math.max(10, Number(options.timeSpanMs) || 1000);
  const maxSize = Math.max(1, parseInt(options.maxBufferSize, 10) || 100);

  return telemetrySubject$.asObservable().pipe(
    bufferTime(timeSpan, null, maxSize),
    filter((batch) => batch.length > 0)
  );
};

/**
 * Rate-limits telemetry events for a specific sensor using RxJS throttleTime.
 * Filters by sensorId first so high-frequency devices do not throttle other sensors.
 *
 * @param {string} sensorId - Target sensor identifier
 * @param {number} [intervalMs=1000] - Throttle window in milliseconds
 * @param {object} [throttleConfig]
 * @param {boolean} [throttleConfig.leading=true]
 * @param {boolean} [throttleConfig.trailing=true]
 * @returns {Observable<object>}
 */
const getThrottledSensorStream = (
  sensorId,
  intervalMs = 1000,
  { leading = true, trailing = true } = {}
) => {
  const interval = Math.max(10, Number(intervalMs) || 1000);
  return getSensorStream(sensorId).pipe(
    throttleTime(interval, undefined, { leading, trailing })
  );
};

/**
 * Computes rolling sliding-window statistics (min, max, avg, latest) over the
 * most recent N numeric readings for a given sensor and metric.
 *
 * @param {string} sensorId - Target sensor identifier
 * @param {string} metric - Measurement key (e.g. 'temperature')
 * @param {number} [windowSize=5] - Number of readings per sliding window
 * @returns {Observable<object>}
 */
const getMetricWindowStatsStream = (sensorId, metric, windowSize = 5) => {
  const targetMetric = String(metric).trim();
  const size = Math.max(1, parseInt(windowSize, 10) || 5);

  return getSensorStream(sensorId).pipe(
    filter((event) => {
      if (!event.measurements || event.measurements[targetMetric] === undefined) {
        return false;
      }
      const val = Number(event.measurements[targetMetric]);
      return !isNaN(val) && isFinite(val);
    }),
    bufferCount(size, 1),
    filter((windowEvents) => windowEvents.length === size),
    map((windowEvents) => {
      const values = windowEvents.map((ev) => Number(ev.measurements[targetMetric]));
      const sum = values.reduce((acc, v) => acc + v, 0);
      const min = Math.min(...values);
      const max = Math.max(...values);
      const latestEvent = windowEvents[windowEvents.length - 1];

      return {
        deviceId: latestEvent.deviceId,
        sensorId: latestEvent.sensorId,
        metric: targetMetric,
        windowSize: size,
        count: values.length,
        min,
        max,
        avg: parseFloat((sum / values.length).toFixed(4)),
        latest: values[values.length - 1],
        timestamp: latestEvent.timestamp,
      };
    })
  );
};

/**
 * Returns the current active subscriber count on the telemetry subject.
 *
 * @returns {number} Active observer count
 */
const getSubscriberCount = () => {
  return telemetrySubject$.observers ? telemetrySubject$.observers.length : 0;
};

/**
 * Returns reactive stream health & throughput counters.
 *
 * @returns {{ totalPublished: number, totalBulkCalls: number, activeSubscribers: number }}
 */
const getStreamStats = () => ({
  totalPublished: streamStats.totalPublished,
  totalBulkCalls: streamStats.totalBulkCalls,
  activeSubscribers: getSubscriberCount(),
});

/**
 * Resets the stream subject and counters (primarily for test isolation and clean teardown).
 */
const resetStream = () => {
  if (telemetrySubject$ && !telemetrySubject$.closed) {
    telemetrySubject$.complete();
  }
  telemetrySubject$ = new Subject();
  streamStats = {
    totalPublished: 0,
    totalBulkCalls: 0,
  };
};

module.exports = {
  publishTelemetry,
  publishBulkTelemetry,
  getTelemetryStream,
  getSensorStream,
  getDeviceStream,
  getMetricThresholdStream,
  getBufferedStream,
  getThrottledSensorStream,
  getMetricWindowStatsStream,
  getSubscriberCount,
  getStreamStats,
  resetStream,
  normalizeTelemetryEvent,
};
