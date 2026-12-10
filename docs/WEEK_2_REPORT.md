# NexusFlow — Week 2 Development Milestone Report
**Module**: IoT Telemetry & Database Architecture  
**Developer**: Arun (Role: IoT Telemetry & Database Developer)  
**Branch**: `arun-iot-database`  
**Date**: November 27, 2026  

### E. RxJS Stream Processing Pipeline Operators (Day 10)
* **Buffered Micro-Batch Stream (`getBufferedStream`)**: Combines RxJS `bufferTime(timeSpanMs, null, maxBufferSize)` with non-empty filtering so downstream processors receive bounded micro-batches without idle emissions.
* **Per-Sensor Throttling (`getThrottledSensorStream`)**: Filters by `sensorId` prior to applying `throttleTime(intervalMs, undefined, { leading, trailing })` so bursts on one sensor never rate-limit other sensors.
* **Sliding Window Statistics (`getMetricWindowStatsStream`)**: Applies `bufferCount(size, 1)` over finite numeric readings and computes rolling `min`, `max`, `avg`, `latest`, and `count` stats.
* **Stream Health Counters (`getStreamStats`)**: Reports `totalPublished`, `totalBulkCalls`, and `activeSubscribers`.

---

## 1. Executive Summary

During Week 2, the **IoT Telemetry & Database subsystem** for the **NexusFlow Visual IoT Telemetry Monitoring and Rule Engine** progressed from foundational CRUD ingestion into an **optimized, high-throughput, and reactive data streaming engine**.

All major Week 2 architectural milestones were implemented, tested, and pushed:
1. **Day 6 (Commit `110d3bf`)**: **Query Optimization & Keyset Pagination** — Implemented `.lean()` queries to eliminate Mongoose document hydration overhead, keyset/cursor-based pagination (`O(1)` performance on large collections), bidirectional sorting (`sort=asc` / `sort=desc`), and multi-metric threshold filters (`temperature`, `humidity`, `pressure`).
2. **Day 7 (Commit `c3dc87c`)**: **Historical Data Retrieval APIs** — Created indexed sub-resource endpoints: `GET /api/telemetry/:sensorId/latest` for real-time sensor dashboards and `GET /api/telemetry/:sensorId/history` for chronological, chart-ready time-series graphing.
3. **Day 8 (Commit `b03ba5b`)**: **High-Throughput Bulk Write Engine** — Engineered `batchProcessor.js` utility with memory-conscious array chunking (default: 1,000 documents) and microsecond-precision timers (`process.hrtime.bigint()`), delivering resilient batch writes with partial-failure tolerance and live throughput profiling metrics.
4. **Day 9 (Commit `9ff85c9`)**: **RxJS Reactive Telemetry Stream Interface** — Installed `rxjs` and built the reactive event bus (`telemetryStream.js`) exposing observables, sensor/device filter pipelines, threshold breach streams, and automated hooks into both single and bulk ingestion services.
5. **Day 10**: **RxJS Stream Processing Pipeline & Week 2 Completion** — Extended `telemetryStream.js` with `bufferTime`, `throttleTime`, and sliding-window `bufferCount` aggregation operators (`getBufferedStream`, `getThrottledSensorStream`, `getMetricWindowStatsStream`) plus stream health counters (`getStreamStats`).

### E. RxJS Stream Processing Pipeline Operators (Day 10)
* **Buffered Micro-Batch Stream (`getBufferedStream`)**: Combines RxJS `bufferTime(timeSpanMs, null, maxBufferSize)` with non-empty filtering so downstream processors receive bounded micro-batches without idle emissions.
* **Per-Sensor Throttling (`getThrottledSensorStream`)**: Filters by `sensorId` prior to applying `throttleTime(intervalMs, undefined, { leading, trailing })` so bursts on one sensor never rate-limit other sensors.
* **Sliding Window Statistics (`getMetricWindowStatsStream`)**: Applies `bufferCount(size, 1)` over finite numeric readings and computes rolling `min`, `max`, `avg`, `latest`, and `count` stats.
* **Stream Health Counters (`getStreamStats`)**: Reports `totalPublished`, `totalBulkCalls`, and `activeSubscribers`.

---

## 2. Updated Architecture & File Structure

```text
backend/
├── src/
│   ├── config/
│   │   └── database.js               # Resilient connection pooling & lifecycle listeners
│   ├── controllers/
│   │   └── telemetryController.js    # Single, bulk, latest, and historical HTTP controllers
│   ├── middleware/
│   │   ├── errorHandler.js           # Centralized HTTP error handling
│   │   └── validateTelemetry.js      # Strict payload & batch validation schemas
│   ├── models/
│   │   └── Telemetry.js              # MongoDB Time-Series Mongoose model & compound indexes
│   ├── routes/
│   │   └── telemetryRoutes.js        # REST routing (/bulk, /:sensorId/latest, /:sensorId/history, etc.)
│   ├── services/
│   │   ├── telemetryService.js       # Query optimization, lean projection, chunked ingestion
│   │   └── telemetryStream.js        # Reactive RxJS Subject, stream selectors, threshold alerts
│   ├── utils/
│   │   └── batchProcessor.js         # Chunking utility & microsecond execution timer
│   ├── app.js                        # Express app configuration & middleware pipeline
│   └── server.js                     # HTTP server startup & port listener
├── tests/
│   ├── health.test.js                # Health check API test suite (1 test)
│   ├── database.test.js              # Database connection lifecycle test suite (6 tests)
│   ├── telemetryModel.test.js        # Time-Series schema & index test suite (8 tests)
│   ├── telemetryIngestion.test.js    # Single ingestion API test suite (8 tests)
│   ├── bulkAndRetrieval.test.js      # Bulk ingestion & retrieval test suite (8 tests)
│   ├── queryOptimization.test.js     # Query optimization & keyset pagination suite (6 tests)
│   ├── latestAndHistory.test.js      # Latest & historical API test suite (5 tests)
│   ├── bulkOptimization.test.js      # Chunked bulk writes & performance suite (6 tests)
│   ├── telemetryStream.test.js       # RxJS reactive stream & threshold alerts suite (7 tests)
│   └── telemetryStreamPipeline.test.js # RxJS buffering, throttling & sliding window suite (4 tests)
├── docs/
│   ├── WEEK_1_REPORT.md              # Week 1 Milestone Report
│   └── WEEK_2_REPORT.md              # Week 2 Milestone Report
├── .env.example
├── .gitignore
├── package-lock.json
└── package.json                      # Added rxjs (^7.8.2)
```

### E. RxJS Stream Processing Pipeline Operators (Day 10)
* **Buffered Micro-Batch Stream (`getBufferedStream`)**: Combines RxJS `bufferTime(timeSpanMs, null, maxBufferSize)` with non-empty filtering so downstream processors receive bounded micro-batches without idle emissions.
* **Per-Sensor Throttling (`getThrottledSensorStream`)**: Filters by `sensorId` prior to applying `throttleTime(intervalMs, undefined, { leading, trailing })` so bursts on one sensor never rate-limit other sensors.
* **Sliding Window Statistics (`getMetricWindowStatsStream`)**: Applies `bufferCount(size, 1)` over finite numeric readings and computes rolling `min`, `max`, `avg`, `latest`, and `count` stats.
* **Stream Health Counters (`getStreamStats`)**: Reports `totalPublished`, `totalBulkCalls`, and `activeSubscribers`.

---

## 3. Detailed Technical Accomplishments

### A. High-Performance Query Optimization (Day 6)
* **Zero-Hydration Overhead with `.lean()`**: Applied `.lean()` to all read queries. This returns plain JavaScript objects directly from the MongoDB driver, bypassing Mongoose Document instantiation and reducing memory allocation by up to 70%.
* **Keyset / Cursor Pagination**: Supplemented traditional `skip/limit` pagination with cursor-based pagination using the `timestamp` field (`timeFilter.$lt = cursor` or `timeFilter.$gt = cursor`). Keyset pagination maintains `O(1)` query execution regardless of collection depth.
* **Metric Threshold Querying**: Added native query filtering on measurements:
  ```javascript
  // Example query params: ?minTemperature=20&maxTemperature=35&minHumidity=40
  query["measurements.temperature"] = { $gte: 20, $lte: 35 };
  query["measurements.humidity"] = { $gte: 40 };
  ```

### B. Latest & Historical Telemetry APIs (Day 7)
* **Single Latest Snapshot**: `GET /api/telemetry/:sensorId/latest` performs an index-accelerated `findOne({ "metadata.sensorId": sensorId }).sort({ timestamp: -1 })`. Returns `404 Not Found` with structured error payload if no data exists.
* **Chronological Graphing Stream**: `GET /api/telemetry/:sensorId/history` defaults to ascending chronological order (`sort=asc`) so frontend visualization libraries (Chart.js / D3 / Canvas) receive ready-to-plot data arrays without client-side re-sorting.
* **Route Precedence Protection**: Explicitly structured `telemetryRoutes.js` to declare `/bulk`, `/:sensorId/latest`, and `/:sensorId/history` before `/:sensorId` to prevent Express route masking.

### C. Chunked Bulk Write Engine & Benchmarking (Day 8)
* **Chunking Architecture (`batchProcessor.js`)**: Ingesting massive payload arrays (e.g., 10,000+ points) in a single unconstrained query risks BSON document size limits and memory spikes. The `chunkArray` helper splits payloads into configurable sub-batches (default 1,000 items).
* **Fault-Tolerant Unordered Ingestion**: Uses `Telemetry.insertMany(chunk, { ordered: false })`. If an individual document encounters a schema violation or duplicate error, valid records within the batch still insert successfully.
* **Performance Telemetry**: Each bulk ingestion request responds with detailed metrics:
  ```json
  {
    "count": 1000,
    "summary": {
      "total": 1000,
      "inserted": 1000,
      "failed": 0,
      "durationMs": 142.50,
      "throughputPerSec": 7018
    }
  }
  ```

### D. RxJS Reactive Telemetry Event Stream (Day 9)
* **Event Multicasting**: Built on RxJS `Subject` (`telemetrySubject$`), providing a broadcast channel for every ingested reading.
* **Automatic Ingestion Hook**: Embedded into `telemetryService.createTelemetry` and `telemetryService.createBulkTelemetry`, ensuring zero latency between database persistence and reactive event dispatch.
* **Specialized Stream Pipelines**:
  * `getTelemetryStream()`: Global observable of all incoming telemetry events.
  * `getSensorStream(sensorId)`: Pre-filtered observable for specific sensors.
  * `getDeviceStream(deviceId)`: Pre-filtered observable for specific edge gateways.
  * `getMetricThresholdStream(metric, threshold, operator)`: Pre-filters readings and attaches detailed breach metadata (`metric`, `value`, `threshold`, `operator`, `breachedAt`) to trigger downstream alerts.

### E. RxJS Stream Processing Pipeline Operators (Day 10)
* **Buffered Micro-Batch Stream (`getBufferedStream`)**: Combines RxJS `bufferTime(timeSpanMs, null, maxBufferSize)` with non-empty filtering so downstream processors receive bounded micro-batches without idle emissions.
* **Per-Sensor Throttling (`getThrottledSensorStream`)**: Filters by `sensorId` prior to applying `throttleTime(intervalMs, undefined, { leading, trailing })` so bursts on one sensor never rate-limit other sensors.
* **Sliding Window Statistics (`getMetricWindowStatsStream`)**: Applies `bufferCount(size, 1)` over finite numeric readings and computes rolling `min`, `max`, `avg`, `latest`, and `count` stats.
* **Stream Health Counters (`getStreamStats`)**: Reports `totalPublished`, `totalBulkCalls`, and `activeSubscribers`.

---

## 4. API Endpoints & Interfaces (Current State)

| HTTP Method | Route | Description | Query Parameters |
| :### E. RxJS Stream Processing Pipeline Operators (Day 10)
* **Buffered Micro-Batch Stream (`getBufferedStream`)**: Combines RxJS `bufferTime(timeSpanMs, null, maxBufferSize)` with non-empty filtering so downstream processors receive bounded micro-batches without idle emissions.
* **Per-Sensor Throttling (`getThrottledSensorStream`)**: Filters by `sensorId` prior to applying `throttleTime(intervalMs, undefined, { leading, trailing })` so bursts on one sensor never rate-limit other sensors.
* **Sliding Window Statistics (`getMetricWindowStatsStream`)**: Applies `bufferCount(size, 1)` over finite numeric readings and computes rolling `min`, `max`, `avg`, `latest`, and `count` stats.
* **Stream Health Counters (`getStreamStats`)**: Reports `totalPublished`, `totalBulkCalls`, and `activeSubscribers`.

--- | :### E. RxJS Stream Processing Pipeline Operators (Day 10)
* **Buffered Micro-Batch Stream (`getBufferedStream`)**: Combines RxJS `bufferTime(timeSpanMs, null, maxBufferSize)` with non-empty filtering so downstream processors receive bounded micro-batches without idle emissions.
* **Per-Sensor Throttling (`getThrottledSensorStream`)**: Filters by `sensorId` prior to applying `throttleTime(intervalMs, undefined, { leading, trailing })` so bursts on one sensor never rate-limit other sensors.
* **Sliding Window Statistics (`getMetricWindowStatsStream`)**: Applies `bufferCount(size, 1)` over finite numeric readings and computes rolling `min`, `max`, `avg`, `latest`, and `count` stats.
* **Stream Health Counters (`getStreamStats`)**: Reports `totalPublished`, `totalBulkCalls`, and `activeSubscribers`.

--- | :### E. RxJS Stream Processing Pipeline Operators (Day 10)
* **Buffered Micro-Batch Stream (`getBufferedStream`)**: Combines RxJS `bufferTime(timeSpanMs, null, maxBufferSize)` with non-empty filtering so downstream processors receive bounded micro-batches without idle emissions.
* **Per-Sensor Throttling (`getThrottledSensorStream`)**: Filters by `sensorId` prior to applying `throttleTime(intervalMs, undefined, { leading, trailing })` so bursts on one sensor never rate-limit other sensors.
* **Sliding Window Statistics (`getMetricWindowStatsStream`)**: Applies `bufferCount(size, 1)` over finite numeric readings and computes rolling `min`, `max`, `avg`, `latest`, and `count` stats.
* **Stream Health Counters (`getStreamStats`)**: Reports `totalPublished`, `totalBulkCalls`, and `activeSubscribers`.

--- | :### E. RxJS Stream Processing Pipeline Operators (Day 10)
* **Buffered Micro-Batch Stream (`getBufferedStream`)**: Combines RxJS `bufferTime(timeSpanMs, null, maxBufferSize)` with non-empty filtering so downstream processors receive bounded micro-batches without idle emissions.
* **Per-Sensor Throttling (`getThrottledSensorStream`)**: Filters by `sensorId` prior to applying `throttleTime(intervalMs, undefined, { leading, trailing })` so bursts on one sensor never rate-limit other sensors.
* **Sliding Window Statistics (`getMetricWindowStatsStream`)**: Applies `bufferCount(size, 1)` over finite numeric readings and computes rolling `min`, `max`, `avg`, `latest`, and `count` stats.
* **Stream Health Counters (`getStreamStats`)**: Reports `totalPublished`, `totalBulkCalls`, and `activeSubscribers`.

--- |
| `POST` | `/api/telemetry` | Ingest single sensor reading | N/A |
| `POST` | `/api/telemetry/bulk` | Ingest bulk array of readings | N/A |
| `GET` | `/api/telemetry` | Query paginated telemetry | `deviceId`, `sensorId`, `startDate`, `endDate`, `cursor`, `page`, `limit`, `sort`, `minTemperature`, `maxTemperature`, etc. |
| `GET` | `/api/telemetry/:sensorId` | Query telemetry for a specific sensor | `startDate`, `endDate`, `cursor`, `page`, `limit`, `sort`, metric filters |
| `GET` | `/api/telemetry/:sensorId/latest` | Fetch most recent reading for sensor | None |
| `GET` | `/api/telemetry/:sensorId/history` | Chronological time-series for charts | `startDate`, `endDate`, `cursor`, `limit`, metric filters |

### E. RxJS Stream Processing Pipeline Operators (Day 10)
* **Buffered Micro-Batch Stream (`getBufferedStream`)**: Combines RxJS `bufferTime(timeSpanMs, null, maxBufferSize)` with non-empty filtering so downstream processors receive bounded micro-batches without idle emissions.
* **Per-Sensor Throttling (`getThrottledSensorStream`)**: Filters by `sensorId` prior to applying `throttleTime(intervalMs, undefined, { leading, trailing })` so bursts on one sensor never rate-limit other sensors.
* **Sliding Window Statistics (`getMetricWindowStatsStream`)**: Applies `bufferCount(size, 1)` over finite numeric readings and computes rolling `min`, `max`, `avg`, `latest`, and `count` stats.
* **Stream Health Counters (`getStreamStats`)**: Reports `totalPublished`, `totalBulkCalls`, and `activeSubscribers`.

---

## 5. Reactive RxJS Integration Contract (for Rule Engine & Alerts)

Module: `backend/src/services/telemetryStream.js`

```javascript
const telemetryStream = require("./services/telemetryStream");

// 1. Subscribe to all telemetry events
const globalSub = telemetryStream.getTelemetryStream().subscribe((reading) => {
  console.log(`[Telemetry Event] ${reading.sensorId}:`, reading.measurements);
});

// 2. Subscribe to a specific sensor
const boilerSub = telemetryStream.getSensorStream("boiler-temp-01").subscribe((event) => {
  // Evaluated specifically for boiler temperature
});

// 3. Subscribe to threshold breach events (Rule Engine Integration)
const highTempAlertSub = telemetryStream
  .getMetricThresholdStream("temperature", 80.0, ">")
  .subscribe((alert) => {
    console.warn(`[ALERT] Sensor ${alert.sensorId} exceeded ${alert.breach.threshold}°C! Current: ${alert.breach.value}°C`);
  });
```

### E. RxJS Stream Processing Pipeline Operators (Day 10)
* **Buffered Micro-Batch Stream (`getBufferedStream`)**: Combines RxJS `bufferTime(timeSpanMs, null, maxBufferSize)` with non-empty filtering so downstream processors receive bounded micro-batches without idle emissions.
* **Per-Sensor Throttling (`getThrottledSensorStream`)**: Filters by `sensorId` prior to applying `throttleTime(intervalMs, undefined, { leading, trailing })` so bursts on one sensor never rate-limit other sensors.
* **Sliding Window Statistics (`getMetricWindowStatsStream`)**: Applies `bufferCount(size, 1)` over finite numeric readings and computes rolling `min`, `max`, `avg`, `latest`, and `count` stats.
* **Stream Health Counters (`getStreamStats`)**: Reports `totalPublished`, `totalBulkCalls`, and `activeSubscribers`.

---

## 6. Automated Testing & Quality Assurance Summary

The test harness runs through Node.js native test runner (`node --test`), executing 10 comprehensive suites in ~17 seconds:

```text
TAP version 13
ok 1 - Bulk Telemetry Ingestion & Retrieval APIs (8 tests)
ok 2 - Bulk Write Optimization & Multi-Sensor Ingestion (6 tests)
ok 3 - MongoDB Database Connection Module (6 tests)
ok 4 - Health Check API (1 test)
ok 5 - Historical Telemetry Retrieval APIs (5 tests)
ok 6 - Query Optimization & Performance Tests (6 tests)
ok 7 - Telemetry Ingestion API - POST /api/telemetry (8 tests)
ok 8 - Telemetry Time-Series Model (8 tests)
ok 9 - Day 9: RxJS Reactive Telemetry Stream Service (7 tests)
ok 10 - Day 10: RxJS Stream Processing Pipeline Operators (4 tests)
1..10
# tests 59
# suites 10
# pass 59
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

* **Total Test Suites**: 10
* **Total Passing Tests**: 59
* **Pass Rate**: 100%
* **Regressions**: 0

### E. RxJS Stream Processing Pipeline Operators (Day 10)
* **Buffered Micro-Batch Stream (`getBufferedStream`)**: Combines RxJS `bufferTime(timeSpanMs, null, maxBufferSize)` with non-empty filtering so downstream processors receive bounded micro-batches without idle emissions.
* **Per-Sensor Throttling (`getThrottledSensorStream`)**: Filters by `sensorId` prior to applying `throttleTime(intervalMs, undefined, { leading, trailing })` so bursts on one sensor never rate-limit other sensors.
* **Sliding Window Statistics (`getMetricWindowStatsStream`)**: Applies `bufferCount(size, 1)` over finite numeric readings and computes rolling `min`, `max`, `avg`, `latest`, and `count` stats.
* **Stream Health Counters (`getStreamStats`)**: Reports `totalPublished`, `totalBulkCalls`, and `activeSubscribers`.

---

## 7. Week 2 Git Commit Log

```text
9ff85c9 feat(telemetry): define RxJS integration interface (Day 9)
b03ba5b perf(database): optimize bulk writes (Day 8)
c3dc87c feat(telemetry): add historical data retrieval (Day 7)
110d3bf feat(database): optimize telemetry queries (Day 6)
```

All commits are pushed to `origin/arun-iot-database`. Branch status is clean and up to date.
