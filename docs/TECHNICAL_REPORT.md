# NexusFlow — Complete Backend Technical Report (Packages, Architecture & Methods)

**Project**: NexusFlow — Visual IoT Telemetry Monitoring and Rule Engine  
**Module**: IoT Telemetry Ingestion, Time-Series Storage & Reactive Stream Interface  
**Developer**: Arun (Role: IoT Telemetry & Database Developer)  
**Branch**: `arun-iot-database`  
**Date**: December 9, 2026  
**Runtime**: Node.js (`v22.23.1`, CommonJS)

---

## 1. Executive Summary

This document provides a comprehensive technical reference for the **NexusFlow IoT Telemetry & Database Backend** implemented across Days 1–10. It covers all installed npm packages, Node.js runtime primitives, database schemas, REST endpoints, middleware, utility helpers, RxJS reactive stream APIs, automated test suites, and local demo verification.

---

## 2. Packages & Dependencies (`backend/package.json`)

### 2.1 Production Dependencies
| Package | Version | Purpose & Key APIs Used | Source Location(s) |
| :--- | :--- | :--- | :--- |
| `express` | `^5.3.0` | Web framework, middleware chain, `express.Router()`, `express.json()`, error-handling middleware `(err, req, res, next)`. | `backend/src/app.js`, `backend/src/routes/telemetryRoutes.js` |
| `mongoose` | `^9.12.2` | MongoDB ODM, connection pooling (`mongoose.connect`, `mongoose.disconnect`, `mongoose.connection.readyState`), Time-Series Schema (`mongoose.Schema`), `Map` field validation, `.lean()` queries, `insertMany`, `countDocuments`, `find`, `findOne`. | `backend/src/config/database.js`, `backend/src/models/Telemetry.js`, `backend/src/services/telemetryService.js` |
| `rxjs` | `^7.8.2` | Reactive event streaming (`Subject`, `asObservable()`), stream filtering, buffering, throttling, and sliding-window aggregation (`filter`, `map`, `bufferTime`, `bufferCount`, `throttleTime` from `rxjs/operators`). | `backend/src/services/telemetryStream.js` |
| `helmet` | `^8.3.0` | Sets security-related HTTP response headers globally across Express routes. | `backend/src/app.js` |
| `cors` | `^2.8.6` | Enables Cross-Origin Resource Sharing (`app.use(cors())`) for frontend/client access. | `backend/src/app.js` |
| `dotenv` | `^18.0.10` | Loads `.env` environment variables (`PORT`, `MONGODB_URI`, pool sizes, timeouts) via `require("dotenv").config()`. | `backend/src/server.js` |

### 2.2 Development & Built-In Node.js Modules
| Package / Built-in | Version | Purpose & Usage | Source Location(s) |
| :--- | :--- | :--- | :--- |
| `nodemon` | `^3.1.14` | Auto-restarts development server (`npm run dev`). | `backend/package.json` |
| `node:test` | Built-in | Native Node.js test runner (`node --test`) providing `describe`, `test`, `before`, `after`, `beforeEach`, `afterEach`. | `backend/tests/*.test.js` |
| `node:assert` | Built-in | Native assertion library (`strictEqual`, `ok`, `deepStrictEqual`, `rejects`, etc.). | `backend/tests/*.test.js` |
| `process.hrtime.bigint()` | Built-in | Nanosecond-resolution monotonic timer for bulk ingestion throughput benchmarking. | `backend/src/utils/batchProcessor.js` |

---

## 3. Architecture & File Structure

```text
backend/
├── src/
│   ├── config/
│   │   └── database.js               # MongoDB connection pooling & lifecycle listeners
│   ├── controllers/
│   │   └── telemetryController.js    # HTTP request/response handlers
│   ├── middleware/
│   │   ├── errorHandler.js           # Centralized Mongoose/HTTP error formatting
│   │   └── validateTelemetry.js      # Single & bulk payload schema validators
│   ├── models/
│   │   └── Telemetry.js              # MongoDB Time-Series Mongoose schema & indexes
│   ├── routes/
│   │   └── telemetryRoutes.js        # Express Router declarations for /api/telemetry
│   ├── services/
│   │   ├── telemetryService.js       # Persistence, .lean() queries, keyset pagination, chunked writes
│   │   └── telemetryStream.js        # RxJS Subject event bus, stream selectors & threshold alerts
│   ├── utils/
│   │   └── batchProcessor.js         # Array chunking & high-resolution timer utilities
│   ├── app.js                        # Express middleware & route mounting
│   └── server.js                     # Application entry point & port binding
├── tests/
│   ├── health.test.js
│   ├── database.test.js
│   ├── telemetryModel.test.js
│   ├── telemetryIngestion.test.js
│   ├── bulkAndRetrieval.test.js
│   ├── queryOptimization.test.js
│   ├── latestAndHistory.test.js
│   ├── bulkOptimization.test.js
│   ├── telemetryStream.test.js
│   └── telemetryStreamPipeline.test.js
├── .env.example
├── package.json
└── package-lock.json
```

---

## 4. Detailed Module & Method Reference

### 4.1 Server & Express Application

#### `backend/src/server.js`
* **`startServer()`**: Loads `.env` via `dotenv`, awaits `connectDB()`, and starts the HTTP server via `app.listen(PORT)` (defaults to `process.env.PORT || 5000`).

#### `backend/src/app.js`
* Registers global middleware in order: `helmet()`, `cors()`, `express.json()`.
* **`GET /health`**: Inline route handler returning `200 OK` with `{ status: "OK", message: "NexusFlow backend is running successfully" }`.
* Mounts `telemetryRoutes` at `/api/telemetry`.
* Mounts `errorHandler` as final middleware.

---

### 4.2 Database Configuration (`backend/src/config/database.js`)
| Symbol | Signature / Behavior |
| :--- | :--- |
| `getDefaultOptions()` | Returns `{ maxPoolSize, minPoolSize, serverSelectionTimeoutMS, socketTimeoutMS }` from env vars with defaults `50`, `10`, `5000`, `45000`. |
| `registerConnectionListeners()` | *(Internal)* Attaches idempotent listeners on `mongoose.connection` for `"connected"`, `"error"`, `"disconnected"`, and `"reconnected"`. |
| `getConnectionState()` | Maps `mongoose.connection.readyState` (`0`–`3`) to `"disconnected"`, `"connected"`, `"connecting"`, `"disconnecting"`, or `"unknown"`. |
| `isDBConnected()` | Returns `mongoose.connection.readyState === 1`. |
| `connectDB(customUri, customOptions = {})` | Default & named export. Connects via `mongoose.connect(uri, options)` defaulting to `process.env.MONGODB_URI \|\| "mongodb://127.0.0.1:27017/nexusflow"`. Re-throws errors when `NODE_ENV === "test"`, otherwise exits (`process.exit(1)`). |
| `disconnectDB()` | Calls `await mongoose.disconnect()` if `readyState !== 0`. |

---

### 4.3 Time-Series Data Model (`backend/src/models/Telemetry.js`)
* **Collection Configuration**:
  * `timeseries: { timeField: "timestamp", metaField: "metadata", granularity: "seconds" }`
  * `timestamps: false`
* **Schema Fields**:
  * `timestamp`: `Date` (required, default `Date.now`, indexed)
  * `metadata.deviceId`: `String` (required, trimmed)
  * `metadata.sensorId`: `String` (required, trimmed)
  * `measurements`: `Map` of `Number` with custom validator ensuring all values are valid numbers (`typeof val === "number" && !isNaN(val)`)
* **Compound Indexes**:
  1. `{ "metadata.sensorId": 1, timestamp: -1 }`
  2. `{ "metadata.deviceId": 1, timestamp: -1 }`
  3. `{ "metadata.deviceId": 1, "metadata.sensorId": 1, timestamp: -1 }`
* **Virtuals & Serialization**:
  * Virtual getters `deviceId` and `sensorId` referencing `this.metadata`.
  * `toJSON` and `toObject` transforms rename `_id` → `id`, remove `__v`, flatten `metadata.deviceId` and `metadata.sensorId` to top-level properties, and convert `measurements` `Map` into a plain object via `Object.fromEntries`.
* **Static Method**:
  * `Telemetry.formatIncomingPayload(payload)`: Converts incoming `{ deviceId, sensorId, timestamp, measurements }` into `{ timestamp: Date, metadata: { deviceId, sensorId }, measurements: Map }`.

---

### 4.4 Middleware Layer

#### `backend/src/middleware/validateTelemetry.js`
| Method | Behavior |
| :--- | :--- |
| `validateSingleReading(reading)` | Checks non-array object, non-empty string `deviceId` & `sensorId`, valid ISO-8601 `timestamp` if supplied, and non-empty `measurements` object containing finite numbers (`typeof val === "number" && !isNaN(val) && isFinite(val)`). Returns `{ valid: boolean, message?: string }`. |
| `validateTelemetry(req, res, next)` | Middleware calling `validateSingleReading(req.body)`; responds `400 ValidationError` on invalid input. |
| `validateBulkTelemetry(req, res, next)` | Accepts `[...]` or `{ readings: [...] }`. Enforces non-empty array and maximum batch limit of `5,000` readings. Validates each element, returning the failing `index` on `400`, and stores `req.readings`. |

#### `backend/src/middleware/errorHandler.js`
| Method | Behavior |
| :--- | :--- |
| `errorHandler(err, req, res, next)` | Delegates if `res.headersSent`. Formats Mongoose `ValidationError` (`400`), Mongoose `CastError` (`400`), or custom `err.status` / `err.statusCode` with `500 InternalServerError` fallback. |

---

### 4.5 Utilities (`backend/src/utils/batchProcessor.js`)
| Method | Behavior |
| :--- | :--- |
| `chunkArray(array, chunkSize = 1000)` | Returns `Array<Array>` slicing large arrays into bounded chunks (minimum chunk size `1`) to prevent memory spikes and BSON size overflows. |
| `startTimer()` | Captures `process.hrtime.bigint()` and returns a closure computing elapsed milliseconds (`Number(end - start) / 1_000_000`). |

---

### 4.6 Telemetry Service (`backend/src/services/telemetryService.js`)
| Method | Parameters & Implementation Details |
| :--- | :--- |
| `formatTelemetryDoc(doc)` | Serializes `.lean()` documents (or Map-backed docs) into `{ id, deviceId, sensorId, timestamp, measurements }` without Mongoose Document hydration overhead. |
| `createTelemetry(payload)` | Calls `Telemetry.formatIncomingPayload(payload)`, instantiates `new Telemetry(formatted)`, runs `await doc.save()`, calls `doc.toJSON()`, publishes via `telemetryStream.publishTelemetry(result)`, and returns `result`. |
| `createBulkTelemetry(readings, options = {})` | Validates non-empty array, starts `startTimer()`, formats payloads, splits via `chunkArray(formattedDocs, options.chunkSize \|\| 1000)`, inserts each chunk with `Telemetry.insertMany(chunk, { ordered: false })` tracking partial errors, calculates `durationMs` and `throughputPerSec`, publishes serialized docs via `telemetryStream.publishBulkTelemetry(serializedDocs)`, and returns `{ count, summary, data }`. |
| `getTelemetry(options = {})` | Supports `deviceId`, `sensorId`, `startDate`, `endDate`, `page` (default `1`), `limit` (default `50`, max `500`), `sort` (`'asc'`/`'desc'`, default `'desc'`), `cursor` keyset pagination (`$gt` on asc / `$lt` on desc), and threshold ranges (`minTemperature`/`maxTemperature`, `minHumidity`/`maxHumidity`, `minPressure`/`maxPressure`). Uses `Telemetry.find(query).sort(...).skip(...).limit(...).lean()` and `Telemetry.countDocuments(query)` in `Promise.all`. Returns `{ pagination, data }`. |
| `getLatestTelemetry(sensorId, options = {})` | Queries `Telemetry.findOne({ "metadata.sensorId": sensorId, ... }).sort({ timestamp: -1 }).lean()` (with `find().limit(1)` fallback) for indexed single-document lookup. |
| `getHistoricalTelemetry(sensorId, options = {})` | Queries `Telemetry.find(query).sort({ timestamp: sortOrder }).limit(limit).lean()` defaulting to `sort = "asc"` and `limit = 100` (max `1000`) for chart plotting. Returns `{ sensorId, query, data }`. |
| `getTelemetryBySensorId(sensorId, options = {})` | Delegates to `getTelemetry({ ...options, sensorId })`. |

---

### 4.7 Reactive RxJS Stream Service (`backend/src/services/telemetryStream.js`)
Uses `Subject` from `rxjs` and `filter`, `map`, `bufferTime`, `bufferCount`, `throttleTime` from `rxjs/operators`:

| Method | Behavior |
| :--- | :--- |
| `normalizeTelemetryEvent(item)` | Normalizes Mongoose documents or raw payloads into `{ id, deviceId, sensorId, timestamp, measurements }`. Returns `null` if invalid or missing `deviceId`/`sensorId`. |
| `publishTelemetry(reading)` | Normalizes reading and emits it via `telemetrySubject$.next(event)`. |
| `publishBulkTelemetry(readings)` | Iterates `readings`, calls `publishTelemetry()`, and returns the count of emitted events. |
| `getTelemetryStream()` | Returns `telemetrySubject$.asObservable()`. |
| `getSensorStream(sensorId)` | Pipes `telemetrySubject$.asObservable()` through `filter((event) => event.sensorId === target)`. |
| `getDeviceStream(deviceId)` | Pipes `telemetrySubject$.asObservable()` through `filter((event) => event.deviceId === target)`. |
| `getMetricThresholdStream(metric, threshold, operator = ">")` | Pipes through `filter` comparing `event.measurements[metric]` against `threshold` (`>`, `>=`, `<`, `<=`, `==`/`===`) and `map` to enrich events with `{ breach: { metric, value, threshold, operator, breachedAt } }`. |
| `getBufferedStream({ timeSpanMs = 1000, maxBufferSize = 100 })` | Pipes through `bufferTime(timeSpan, null, maxSize)` and `filter((batch) => batch.length > 0)` to emit populated micro-batches. |
| `getThrottledSensorStream(sensorId, intervalMs = 1000, { leading = true, trailing = true })` | Filters by `sensorId` first, then applies `throttleTime(interval, undefined, { leading, trailing })` per sensor. |
| `getMetricWindowStatsStream(sensorId, metric, windowSize = 5)` | Filters by `sensorId` and finite numeric `metric`, applies sliding `bufferCount(size, 1)`, drops partial teardown windows, and computes `{ deviceId, sensorId, metric, windowSize, count, min, max, avg, latest, timestamp }`. |
| `getSubscriberCount()` | Returns `telemetrySubject$.observers.length` (or `0`). |
| `getStreamStats()` | Returns `{ totalPublished, totalBulkCalls, activeSubscribers }`. |
| `resetStream()` | Completes the current `telemetrySubject$`, re-initializes `new Subject()`, and resets counters. |

---

### 4.8 Controllers & Routes (`backend/src/controllers/telemetryController.js` & `backend/src/routes/telemetryRoutes.js`)

Routes are ordered so static and nested sub-paths precede `/:sensorId`:

| HTTP Method & Route | Middleware | Controller Method | Success Status |
| :--- | :--- | :--- | :--- |
| `POST /api/telemetry/bulk` | `validateBulkTelemetry` | `ingestBulk` | `201 Created` |
| `POST /api/telemetry` | `validateTelemetry` | `ingestReading` | `201 Created` |
| `GET /api/telemetry` | — | `getAllTelemetry` | `200 OK` |
| `GET /api/telemetry/:sensorId/latest` | — | `getLatest` | `200 OK` (`404` if missing) |
| `GET /api/telemetry/:sensorId/history` | — | `getHistory` | `200 OK` |
| `GET /api/telemetry/:sensorId` | — | `getBySensorId` | `200 OK` |

---

## 5. Automated Testing & Verification

### 5.1 Automated Test Suites (`backend/tests/`)
Executed via `node --test` (using stubs/spies on Mongoose persistence and query methods so all tests run without requiring a host MongoDB daemon):
1. `health.test.js` — `GET /health` verification
2. `database.test.js` — Connection options, state transitions, graceful disconnect, test-mode error propagation
3. `telemetryModel.test.js` — Time-series schema options, validation rules, `Map` measurements, `toJSON`, compound indexes
4. `telemetryIngestion.test.js` — Single ingestion (`POST /api/telemetry`) and validation edge cases
5. `bulkAndRetrieval.test.js` — Bulk ingestion and paginated/filtered `GET /api/telemetry`
6. `queryOptimization.test.js` — `.lean()`, cursor pagination, bidirectional sort, measurement threshold filters
7. `latestAndHistory.test.js` — `/:sensorId/latest` (including `404`) and `/:sensorId/history` chronological order
8. `bulkOptimization.test.js` — `chunkArray`, `startTimer`, partial write tolerance, bulk `summary` throughput metrics
9. `telemetryStream.test.js` — RxJS emission, sensor/device filtering, threshold breach alerts, subscriber tracking, and `telemetryService` hooks

* **Day 10 Automated Test Run (after final code edit)**: **59/59 tests passed** across **10/10 suites** (`0` failures), adding `telemetryStreamPipeline.test.js` (`bufferTime`, `throttleTime`, sliding `bufferCount`, `getStreamStats`).

### 5.2 Local Demo Verification
Because the local Windows `MongoDB` service and Docker Desktop daemon were stopped on the host, the backend was also verified live on `http://localhost:5000` using an in-memory harness (`demoServer.js`), confirming end-to-end HTTP responses for:
* `GET /health` (`status: "OK"`)
* `POST /api/telemetry` (`temperature: 55.2`, triggering live `[RxJS ALERT]`)
* `POST /api/telemetry/bulk` (`count: 2`, `durationMs: 3.36`, `throughputPerSec: 595`, triggering live `[RxJS ALERT]` for `74 > 50`)
* `GET /api/telemetry/temperature-001/latest`
* `GET /api/telemetry/temperature-001/history` (`count: 5`, chronological `sort: "asc"`)
* `GET /api/telemetry?minTemperature=50&sort=desc` (`total: 3`, `nextCursor`, `hasMore: false`)

---

## 6. Git Commit Log (`arun-iot-database`)
* `4bf5ad2` — `chore: initialize NexusFlow backend structure` (base backend)
* `b1ae022` — `chore: initialize telemetry backend structure` (Day 1)
* `002116d` — `feat(database): configure MongoDB connection` (Day 2)
* `0f2d1aa` — `feat(database): implement telemetry time-series schema` (Day 3)
* `a4b216b` — `feat(telemetry): implement sensor ingestion API` (Day 4)
* `1f4c169` — `feat(telemetry): implement bulk ingestion` (Day 5)
* `110d3bf` — `feat(database): optimize telemetry queries` (Day 6)
* `c3dc87c` — `feat(telemetry): add historical data retrieval` (Day 7)
* `b03ba5b` — `perf(database): optimize bulk writes` (Day 8)
* `9ff85c9` — `feat(telemetry): define RxJS integration interface` (Day 9)
