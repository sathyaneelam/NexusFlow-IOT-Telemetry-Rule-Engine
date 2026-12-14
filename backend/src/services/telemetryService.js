const Telemetry = require("../models/Telemetry");
const { chunkArray, startTimer } = require("../utils/batchProcessor");
const { evaluateMeasurements } = require("../utils/thresholdEvaluator");
const telemetryStream = require("./telemetryStream");

const VALID_AGGREGATION_INTERVALS = new Set(["minute", "hour", "day"]);

/**
 * Shared filter builder for telemetry queries and aggregation $match stages.
 *
 * @param {object} [options]
 * @param {string} [options.deviceId]
 * @param {string} [options.sensorId]
 * @param {string|Date} [options.startDate]
 * @param {string|Date} [options.endDate]
 * @param {string|Date} [options.cursor]
 * @param {number} [options.sortOrder=-1]
 * @returns {object} MongoDB query filter object
 */
const buildBaseQuery = (options = {}, sortOrder = -1) => {
  const { deviceId, sensorId, startDate, endDate, cursor } = options;
  const query = {};

  if (deviceId) {
    query["metadata.deviceId"] = String(deviceId).trim();
  }

  if (sensorId) {
    query["metadata.sensorId"] = String(sensorId).trim();
  }

  const timeFilter = {};
  if (startDate) {
    const s = new Date(startDate);
    if (!isNaN(s.getTime())) timeFilter.$gte = s;
  }
  if (endDate) {
    const e = new Date(endDate);
    if (!isNaN(e.getTime())) timeFilter.$lte = e;
  }
  if (cursor) {
    const c = new Date(cursor);
    if (!isNaN(c.getTime())) {
      if (sortOrder === 1) {
        timeFilter.$gt = c;
      } else {
        timeFilter.$lt = c;
      }
    }
  }
  if (Object.keys(timeFilter).length > 0) {
    query.timestamp = timeFilter;
  }

  return query;
};

/**
 * Normalizes a plain object or Map of measurements to a plain JS object.
 *
 * @param {Map|object|undefined} raw
 * @returns {object}
 */
const normalizeMeasurements = (raw) => {
  if (!raw) return {};
  return raw instanceof Map ? Object.fromEntries(raw) : raw;
};

/**
 * Lightweight document formatter for .lean() query results.
 * Bypasses Mongoose Document hydration overhead for high-throughput reads.
 *
 * @param {object} doc - Raw document from MongoDB
 * @returns {object} Clean API-ready object
 */
const formatTelemetryDoc = (doc) => {
  if (!doc) return null;
  const id = doc._id ? doc._id.toString() : doc.id;
  const deviceId = doc.metadata ? doc.metadata.deviceId : doc.deviceId;
  const sensorId = doc.metadata ? doc.metadata.sensorId : doc.sensorId;
  const timestamp = doc.timestamp
    ? doc.timestamp instanceof Date
      ? doc.timestamp.toISOString()
      : doc.timestamp
    : undefined;

  return {
    id,
    deviceId,
    sensorId,
    timestamp,
    measurements: normalizeMeasurements(doc.measurements),
  };
};

/**
 * Persists a single telemetry reading to the MongoDB Time-Series collection.
 *
 * @param {object} payload - Incoming telemetry payload
 * @returns {Promise<object>} Clean serialized JSON representation
 */
const createTelemetry = async (payload) => {
  const formatted = Telemetry.formatIncomingPayload(payload);
  const doc = new Telemetry(formatted);
  await doc.save();
  const result = doc.toJSON();
  telemetryStream.publishTelemetry(result);
  return result;
};

/**
 * Ingests multiple telemetry readings in bulk using optimized chunked batch writes.
 * Supports heterogeneous sensor and device streams with microsecond precision timers.
 *
 * @param {Array<object>} readings - Array of telemetry readings
 * @param {object} [options]
 * @param {number} [options.chunkSize=1000] - Sub-batch chunk size
 * @returns {Promise<{ count: number, summary: object, data: Array<object> }>}
 */
const createBulkTelemetry = async (readings, options = {}) => {
  if (!Array.isArray(readings) || readings.length === 0) {
    throw new Error("Readings must be a non-empty array");
  }

  const getDuration = startTimer();
  const chunkSize = options.chunkSize || 1000;
  const formattedDocs = readings.map((r) => Telemetry.formatIncomingPayload(r));
  const chunks = chunkArray(formattedDocs, chunkSize);

  const insertedDocs = [];
  let writeErrors = 0;

  for (const chunk of chunks) {
    try {
      const result = await Telemetry.insertMany(chunk, { ordered: false });
      insertedDocs.push(...result);
    } catch (err) {
      if (err.insertedDocs && Array.isArray(err.insertedDocs)) {
        insertedDocs.push(...err.insertedDocs);
        writeErrors += chunk.length - err.insertedDocs.length;
      } else {
        writeErrors += chunk.length;
      }
    }
  }

  const durationMs = parseFloat(getDuration().toFixed(2));
  const serializedDocs = insertedDocs.map((doc) =>
    typeof doc.toJSON === "function" ? doc.toJSON() : formatTelemetryDoc(doc)
  );

  telemetryStream.publishBulkTelemetry(serializedDocs);

  return {
    count: insertedDocs.length,
    summary: {
      total: readings.length,
      inserted: insertedDocs.length,
      failed: writeErrors,
      durationMs,
      throughputPerSec:
        durationMs > 0 ? Math.round((insertedDocs.length / durationMs) * 1000) : 0,
    },
    data: serializedDocs,
  };
};

/**
 * Retrieves paginated telemetry readings supporting filters by deviceId,
 * sensorId, date ranges, metric threshold queries, and cursor-based pagination.
 * Utilizes .lean() for minimal memory footprint and fast serialization.
 *
 * @param {object} options
 * @param {string} [options.deviceId]
 * @param {string} [options.sensorId]
 * @param {string|Date} [options.startDate]
 * @param {string|Date} [options.endDate]
 * @param {number} [options.page=1]
 * @param {number} [options.limit=50]
 * @param {string} [options.sort='desc'] - 'asc' or 'desc'
 * @param {string|Date} [options.cursor] - Timestamp cursor for O(1) keyset pagination
 * @param {number} [options.minTemperature]
 * @param {number} [options.maxTemperature]
 * @param {number} [options.minHumidity]
 * @param {number} [options.maxHumidity]
 * @param {number} [options.minPressure]
 * @param {number} [options.maxPressure]
 * @returns {Promise<{ pagination: object, data: Array<object> }>}
 */
const getTelemetry = async (options = {}) => {
  const { cursor } = options;

  const page = Math.max(1, parseInt(options.page, 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(options.limit, 10) || 50));
  const skip = (page - 1) * limit;
  const sortOrder = String(options.sort || "").toLowerCase() === "asc" ? 1 : -1;

  // Build query filter
  const query = buildBaseQuery(options, sortOrder);

  // Measurement threshold filters
  const metricConfigs = [
    { key: "temperature", min: options.minTemperature, max: options.maxTemperature },
    { key: "humidity", min: options.minHumidity, max: options.maxHumidity },
    { key: "pressure", min: options.minPressure, max: options.maxPressure },
  ];

  for (const m of metricConfigs) {
    const mFilter = {};
    if (m.min !== undefined && !isNaN(Number(m.min))) {
      mFilter.$gte = Number(m.min);
    }
    if (m.max !== undefined && !isNaN(Number(m.max))) {
      mFilter.$lte = Number(m.max);
    }
    if (Object.keys(mFilter).length > 0) {
      query[`measurements.${m.key}`] = mFilter;
    }
  }

  // Execute query using .lean() when available for zero Mongoose document hydration overhead
  const findQuery = Telemetry.find(query)
    .sort({ timestamp: sortOrder })
    .skip(cursor ? 0 : skip)
    .limit(limit);

  const [total, rawDocs] = await Promise.all([
    Telemetry.countDocuments(query),
    typeof findQuery.lean === "function" ? findQuery.lean() : findQuery,
  ]);

  const formattedData = rawDocs.map(formatTelemetryDoc);
  const nextCursor =
    formattedData.length > 0 ? formattedData[formattedData.length - 1].timestamp : null;

  return {
    pagination: {
      page: cursor ? null : page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
      nextCursor,
      hasMore: formattedData.length === limit,
    },
    data: formattedData,
  };
};

/**
 * Retrieves the single most recent telemetry reading for a given sensorId.
 * Highly optimized using the compound index { "metadata.sensorId": 1, timestamp: -1 }.
 *
 * @param {string} sensorId
 * @param {object} [options]
 * @param {string} [options.deviceId]
 * @returns {Promise<object|null>}
 */
const getLatestTelemetry = async (sensorId, options = {}) => {
  if (!sensorId) {
    throw new Error("Sensor ID is required");
  }

  const query = {
    "metadata.sensorId": String(sensorId).trim(),
  };

  if (options.deviceId) {
    query["metadata.deviceId"] = String(options.deviceId).trim();
  }

  let findOneQuery;
  if (typeof Telemetry.findOne === "function") {
    findOneQuery = Telemetry.findOne(query).sort({ timestamp: -1 });
  } else {
    const findQ = Telemetry.find(query).sort({ timestamp: -1 }).limit(1);
    const docs = typeof findQ.lean === "function" ? await findQ.lean() : await findQ;
    return docs && docs.length > 0 ? formatTelemetryDoc(docs[0]) : null;
  }

  const doc =
    typeof findOneQuery.lean === "function"
      ? await findOneQuery.lean()
      : await findOneQuery;

  return doc ? formatTelemetryDoc(doc) : null;
};

/**
 * Retrieves historical telemetry for charting and time-series reports.
 * Defaults to chronological ascending order (oldest to newest) for chart plotting.
 *
 * @param {string} sensorId
 * @param {object} [options]
 * @param {string} [options.deviceId]
 * @param {string|Date} [options.startDate]
 * @param {string|Date} [options.endDate]
 * @param {number} [options.limit=100]
 * @param {string} [options.sort='asc']
 * @returns {Promise<object>}
 */
const getHistoricalTelemetry = async (sensorId, options = {}) => {
  if (!sensorId) {
    throw new Error("Sensor ID is required");
  }

  const { deviceId, startDate, endDate, sort } = options;
  const limit = Math.min(1000, Math.max(1, parseInt(options.limit, 10) || 100));
  const sortOrder = String(sort || "asc").toLowerCase() === "desc" ? -1 : 1;

  const query = {
    "metadata.sensorId": String(sensorId).trim(),
  };

  if (deviceId) {
    query["metadata.deviceId"] = String(deviceId).trim();
  }

  if (startDate || endDate) {
    query.timestamp = {};
    if (startDate) {
      const s = new Date(startDate);
      if (!isNaN(s.getTime())) query.timestamp.$gte = s;
    }
    if (endDate) {
      const e = new Date(endDate);
      if (!isNaN(e.getTime())) query.timestamp.$lte = e;
    }
  }

  const findQuery = Telemetry.find(query).sort({ timestamp: sortOrder }).limit(limit);
  const rawDocs =
    typeof findQuery.lean === "function" ? await findQuery.lean() : await findQuery;

  const formattedData = rawDocs.map(formatTelemetryDoc);

  return {
    sensorId,
    query: {
      deviceId: deviceId || null,
      startDate: startDate || null,
      endDate: endDate || null,
      limit,
      sort: sortOrder === 1 ? "asc" : "desc",
      count: formattedData.length,
    },
    data: formattedData,
  };
};

/**
 * Retrieves telemetry for a specific sensorId with optional date/metric filtering and pagination.
 *
 * @param {string} sensorId
 * @param {object} options
 * @returns {Promise<{ pagination: object, data: Array<object> }>}
 */
const getTelemetryBySensorId = async (sensorId, options = {}) => {
  return getTelemetry({ ...options, sensorId });
};

/**
 * Aggregates min, max, avg, and sample counts per metric using MongoDB pipelines.
 * Optionally buckets readings into minute, hour, or day intervals via $dateTrunc.
 *
 * @param {object} [options]
 * @param {string} [options.deviceId]
 * @param {string} [options.sensorId]
 * @param {string|Date} [options.startDate]
 * @param {string|Date} [options.endDate]
 * @param {string} [options.interval] - Optional rollup bucket ('minute' | 'hour' | 'day')
 * @returns {Promise<object>}
 */
const getTelemetryStats = async (options = {}) => {
  const interval = options.interval ? String(options.interval).trim().toLowerCase() : null;
  if (interval && !VALID_AGGREGATION_INTERVALS.has(interval)) {
    const err = new Error("Invalid interval: must be one of 'minute', 'hour', or 'day'");
    err.statusCode = 400;
    err.name = "ValidationError";
    throw err;
  }

  const matchStage = buildBaseQuery({
    deviceId: options.deviceId,
    sensorId: options.sensorId,
    startDate: options.startDate,
    endDate: options.endDate,
  });

  const pipeline = [];
  if (Object.keys(matchStage).length > 0) {
    pipeline.push({ $match: matchStage });
  }

  pipeline.push(
    {
      $addFields: {
        measurementEntries: {
          $objectToArray: { $ifNull: ["$measurements", {}] },
        },
      },
    },
    { $unwind: "$measurementEntries" }
  );

  if (interval) {
    pipeline.push(
      {
        $group: {
          _id: {
            bucket: { $dateTrunc: { date: "$timestamp", unit: interval } },
            metric: "$measurementEntries.k",
          },
          min: { $min: "$measurementEntries.v" },
          max: { $max: "$measurementEntries.v" },
          avg: { $avg: "$measurementEntries.v" },
          count: { $sum: 1 },
        },
      },
      { $sort: { "_id.bucket": 1, "_id.metric": 1 } }
    );

    const rows = await Telemetry.aggregate(pipeline);
    const bucketMap = new Map();

    for (const row of rows) {
      const ts =
        row._id.bucket instanceof Date
          ? row._id.bucket.toISOString()
          : String(row._id.bucket);
      if (!bucketMap.has(ts)) {
        bucketMap.set(ts, { timestamp: ts, metrics: {} });
      }
      bucketMap.get(ts).metrics[row._id.metric] = {
        min: row.min,
        max: row.max,
        avg: typeof row.avg === "number" ? parseFloat(row.avg.toFixed(4)) : row.avg,
        count: row.count,
      };
    }

    return {
      interval,
      buckets: Array.from(bucketMap.values()),
    };
  }

  pipeline.push(
    {
      $group: {
        _id: "$measurementEntries.k",
        min: { $min: "$measurementEntries.v" },
        max: { $max: "$measurementEntries.v" },
        avg: { $avg: "$measurementEntries.v" },
        count: { $sum: 1 },
        firstTimestamp: { $min: "$timestamp" },
        lastTimestamp: { $max: "$timestamp" },
      },
    },
    { $sort: { _id: 1 } }
  );

  const rows = await Telemetry.aggregate(pipeline);
  const metrics = {};
  let totalReadings = 0;
  let firstTimestamp = null;
  let lastTimestamp = null;

  for (const row of rows) {
    const firstIso =
      row.firstTimestamp instanceof Date
        ? row.firstTimestamp.toISOString()
        : row.firstTimestamp || null;
    const lastIso =
      row.lastTimestamp instanceof Date
        ? row.lastTimestamp.toISOString()
        : row.lastTimestamp || null;

    if (firstIso && (!firstTimestamp || firstIso < firstTimestamp)) {
      firstTimestamp = firstIso;
    }
    if (lastIso && (!lastTimestamp || lastIso > lastTimestamp)) {
      lastTimestamp = lastIso;
    }
    if (row.count > totalReadings) {
      totalReadings = row.count;
    }

    metrics[row._id] = {
      min: row.min,
      max: row.max,
      avg: typeof row.avg === "number" ? parseFloat(row.avg.toFixed(4)) : row.avg,
      count: row.count,
      firstTimestamp: firstIso,
      lastTimestamp: lastIso,
    };
  }

  return {
    summary: {
      totalMetrics: Object.keys(metrics).length,
      totalReadings,
      firstTimestamp,
      lastTimestamp,
    },
    metrics,
  };
};

/**
 * Aggregates distinct active deviceId / sensorId pairs with reading counts
 * and most recent measurement snapshots.
 *
 * @param {object} [options]
 * @param {string} [options.deviceId]
 * @returns {Promise<{ count: number, devices: Array<object> }>}
 */
const getDeviceSummary = async (options = {}) => {
  const matchStage = buildBaseQuery({ deviceId: options.deviceId });
  const pipeline = [];

  if (Object.keys(matchStage).length > 0) {
    pipeline.push({ $match: matchStage });
  }

  pipeline.push(
    { $sort: { timestamp: -1 } },
    {
      $group: {
        _id: {
          deviceId: "$metadata.deviceId",
          sensorId: "$metadata.sensorId",
        },
        readingCount: { $sum: 1 },
        firstSeen: { $min: "$timestamp" },
        lastSeen: { $max: "$timestamp" },
        latestMeasurements: { $first: "$measurements" },
      },
    },
    { $sort: { "_id.deviceId": 1, "_id.sensorId": 1 } }
  );

  const rows = await Telemetry.aggregate(pipeline);
  const devices = rows.map((row) => ({
    deviceId: row._id?.deviceId || null,
    sensorId: row._id?.sensorId || null,
    readingCount: row.readingCount,
    firstSeen:
      row.firstSeen instanceof Date ? row.firstSeen.toISOString() : row.firstSeen || null,
    lastSeen:
      row.lastSeen instanceof Date ? row.lastSeen.toISOString() : row.lastSeen || null,
    latestMeasurements: normalizeMeasurements(row.latestMeasurements),
  }));

  return {
    count: devices.length,
    devices,
  };
};

/**
 * Evaluates the latest persisted reading for a sensor against default or custom thresholds.
 *
 * @param {string} sensorId
 * @param {object} [options]
 * @param {string} [options.deviceId]
 * @param {object} [options.customThresholds]
 * @returns {Promise<{ reading: object, evaluation: object }|null>}
 */
const evaluateSensorLatest = async (sensorId, options = {}) => {
  const latest = await getLatestTelemetry(sensorId, { deviceId: options.deviceId });
  if (!latest) return null;

  const evaluation = evaluateMeasurements(
    latest.measurements,
    options.customThresholds
  );

  return {
    reading: latest,
    evaluation,
  };
};

/**
 * Escapes a single CSV cell per RFC-4180 while mitigating spreadsheet formula prefixes on strings.
 *
 * @param {string|number|null|undefined} value
 * @returns {string}
 */
const escapeCsvCell = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Formats normalized telemetry documents into an RFC-4180 CSV string with dynamic metric columns.
 *
 * @param {Array<object>} docs
 * @returns {string}
 */
const formatTelemetryCsv = (docs = []) => {
  const metricSet = new Set();
  for (const doc of docs) {
    if (doc.measurements && typeof doc.measurements === "object") {
      for (const key of Object.keys(doc.measurements)) {
        metricSet.add(key);
      }
    }
  }

  const metricKeys = Array.from(metricSet).sort();
  const headers = ["id", "deviceId", "sensorId", "timestamp", ...metricKeys];
  const lines = [headers.join(",")];

  for (const doc of docs) {
    const row = [
      escapeCsvCell(doc.id),
      escapeCsvCell(doc.deviceId),
      escapeCsvCell(doc.sensorId),
      escapeCsvCell(doc.timestamp),
      ...metricKeys.map((k) =>
        doc.measurements && doc.measurements[k] !== undefined
          ? escapeCsvCell(doc.measurements[k])
          : ""
      ),
    ];
    lines.push(row.join(","));
  }

  return lines.join("\n");
};

/**
 * Exports filtered telemetry readings in JSON or CSV format.
 *
 * @param {object} [options]
 * @param {string} [options.format='json'] - 'json' | 'csv'
 * @param {string} [options.deviceId]
 * @param {string} [options.sensorId]
 * @param {string|Date} [options.startDate]
 * @param {string|Date} [options.endDate]
 * @param {number} [options.limit=1000]
 * @param {string} [options.sort='asc']
 * @returns {Promise<object>}
 */
const exportTelemetry = async (options = {}) => {
  const format = String(options.format || "json").trim().toLowerCase();
  if (format !== "json" && format !== "csv") {
    const err = new Error("Invalid export format: must be 'json' or 'csv'");
    err.statusCode = 400;
    err.name = "ValidationError";
    throw err;
  }

  const limit = Math.min(10000, Math.max(1, parseInt(options.limit, 10) || 1000));
  const sortOrder = String(options.sort || "asc").toLowerCase() === "desc" ? -1 : 1;

  const query = buildBaseQuery(
    {
      deviceId: options.deviceId,
      sensorId: options.sensorId,
      startDate: options.startDate,
      endDate: options.endDate,
    },
    sortOrder
  );

  const findQuery = Telemetry.find(query).sort({ timestamp: sortOrder }).limit(limit);
  const rawDocs =
    typeof findQuery.lean === "function" ? await findQuery.lean() : await findQuery;
  const formatted = rawDocs.map(formatTelemetryDoc);

  if (format === "csv") {
    return {
      format: "csv",
      count: formatted.length,
      content: formatTelemetryCsv(formatted),
    };
  }

  return {
    format: "json",
    count: formatted.length,
    data: formatted,
  };
};

/**
 * Purges telemetry records older than a specified cutoff date or retention window.
 * Requires either a valid beforeDate or positive retentionDays to prevent accidental full wipes.
 *
 * @param {object} [options]
 * @param {string|Date} [options.beforeDate]
 * @param {number} [options.retentionDays]
 * @param {string} [options.deviceId]
 * @param {string} [options.sensorId]
 * @returns {Promise<{ deletedCount: number, cutoffDate: string, filters: object }>}
 */
const purgeTelemetry = async (options = {}) => {
  const { beforeDate, retentionDays, deviceId, sensorId } = options;
  let cutoff = null;

  if (beforeDate !== undefined && beforeDate !== null && beforeDate !== "") {
    const parsed = new Date(beforeDate);
    if (isNaN(parsed.getTime())) {
      const err = new Error("Invalid 'beforeDate': must be a valid ISO-8601 date");
      err.statusCode = 400;
      err.name = "ValidationError";
      throw err;
    }
    cutoff = parsed;
  } else if (retentionDays !== undefined && retentionDays !== null && retentionDays !== "") {
    const days = Number(retentionDays);
    if (!Number.isFinite(days) || days <= 0) {
      const err = new Error("Invalid 'retentionDays': must be a positive number");
      err.statusCode = 400;
      err.name = "ValidationError";
      throw err;
    }
    cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  } else {
    const err = new Error(
      "Either 'beforeDate' or positive 'retentionDays' is required for telemetry cleanup"
    );
    err.statusCode = 400;
    err.name = "ValidationError";
    throw err;
  }

  const query = buildBaseQuery({ deviceId, sensorId });
  query.timestamp = { $lt: cutoff };

  const result = await Telemetry.deleteMany(query);

  return {
    deletedCount: result?.deletedCount || 0,
    cutoffDate: cutoff.toISOString(),
    filters: {
      deviceId: deviceId ? String(deviceId).trim() : null,
      sensorId: sensorId ? String(sensorId).trim() : null,
    },
  };
};

/**
 * Deletes all telemetry readings belonging to a specific sensorId (e.g. decommissioned hardware).
 *
 * @param {string} sensorId
 * @param {object} [options]
 * @param {string} [options.deviceId]
 * @returns {Promise<{ sensorId: string, deletedCount: number }>}
 */
const deleteSensorTelemetry = async (sensorId, options = {}) => {
  const cleanSensorId = sensorId ? String(sensorId).trim() : "";
  if (!cleanSensorId) {
    const err = new Error("Sensor ID is required");
    err.statusCode = 400;
    err.name = "ValidationError";
    throw err;
  }

  const query = buildBaseQuery({
    sensorId: cleanSensorId,
    deviceId: options.deviceId,
  });

  const result = await Telemetry.deleteMany(query);

  return {
    sensorId: cleanSensorId,
    deletedCount: result?.deletedCount || 0,
  };
};

module.exports = {
  createTelemetry,
  createBulkTelemetry,
  getTelemetry,
  getTelemetryBySensorId,
  getLatestTelemetry,
  getHistoricalTelemetry,
  getTelemetryStats,
  getDeviceSummary,
  evaluateSensorLatest,
  exportTelemetry,
  formatTelemetryCsv,
  purgeTelemetry,
  deleteSensorTelemetry,
  formatTelemetryDoc,
};
