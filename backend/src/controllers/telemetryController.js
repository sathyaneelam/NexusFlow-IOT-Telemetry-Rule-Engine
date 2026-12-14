const { filter } = require("rxjs/operators");
const telemetryService = require("../services/telemetryService");
const telemetryStream = require("../services/telemetryStream");

const THRESHOLD_PARAM_CONFIG = [
  { metric: "temperature", minKey: "tempMin", maxKey: "tempMax" },
  { metric: "humidity", minKey: "humidityMin", maxKey: "humidityMax" },
];

/**
 * Parses optional metric min/max query bounds into a threshold override map.
 * Throws a 400 ValidationError when bounds are non-numeric or min > max.
 */
const parseThresholdQueryBounds = (query) => {
  const customThresholds = {};

  for (const cfg of THRESHOLD_PARAM_CONFIG) {
    const rawMin = query[cfg.minKey];
    const rawMax = query[cfg.maxKey];
    if (rawMin === undefined && rawMax === undefined) continue;

    const override = {};
    if (rawMin !== undefined) {
      const val = Number(rawMin);
      if (rawMin === "" || !Number.isFinite(val)) {
        const err = new Error(`Invalid numeric value for '${cfg.minKey}'`);
        err.statusCode = 400;
        err.name = "ValidationError";
        throw err;
      }
      override.min = val;
    }
    if (rawMax !== undefined) {
      const val = Number(rawMax);
      if (rawMax === "" || !Number.isFinite(val)) {
        const err = new Error(`Invalid numeric value for '${cfg.maxKey}'`);
        err.statusCode = 400;
        err.name = "ValidationError";
        throw err;
      }
      override.max = val;
    }
    if (
      override.min !== undefined &&
      override.max !== undefined &&
      override.min > override.max
    ) {
      const err = new Error(`'${cfg.minKey}' cannot exceed '${cfg.maxKey}'`);
      err.statusCode = 400;
      err.name = "ValidationError";
      throw err;
    }

    customThresholds[cfg.metric] = override;
  }

  return customThresholds;
};

/**
 * Controller to handle single telemetry reading ingestion.
 * POST /api/telemetry
 */
const ingestReading = async (req, res, next) => {
  try {
    const savedReading = await telemetryService.createTelemetry(req.body);

    return res.status(201).json({
      success: true,
      message: "Telemetry reading ingested successfully",
      data: savedReading,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to handle bulk telemetry ingestion with throughput performance tracking.
 * POST /api/telemetry/bulk
 */
const ingestBulk = async (req, res, next) => {
  try {
    const readings = req.readings || req.body.readings || req.body;
    const result = await telemetryService.createBulkTelemetry(readings);

    return res.status(201).json({
      success: true,
      message: "Bulk telemetry ingested successfully",
      count: result.count,
      summary: result.summary,
      data: result.data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to retrieve paginated telemetry readings.
 * Supports filters: deviceId, sensorId, startDate, endDate, sort, cursor, and metric thresholds.
 * GET /api/telemetry
 */
const getAllTelemetry = async (req, res, next) => {
  try {
    const {
      deviceId,
      sensorId,
      startDate,
      endDate,
      page,
      limit,
      sort,
      cursor,
      minTemperature,
      maxTemperature,
      minHumidity,
      maxHumidity,
      minPressure,
      maxPressure,
    } = req.query;

    const result = await telemetryService.getTelemetry({
      deviceId,
      sensorId,
      startDate,
      endDate,
      page,
      limit,
      sort,
      cursor,
      minTemperature,
      maxTemperature,
      minHumidity,
      maxHumidity,
      minPressure,
      maxPressure,
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to retrieve the latest telemetry reading for a given sensorId.
 * GET /api/telemetry/:sensorId/latest
 */
const getLatest = async (req, res, next) => {
  try {
    const { sensorId } = req.params;
    const { deviceId } = req.query;

    const latest = await telemetryService.getLatestTelemetry(sensorId, { deviceId });

    if (!latest) {
      return res.status(404).json({
        success: false,
        error: "NotFoundError",
        message: `No telemetry readings found for sensor '${sensorId}'`,
      });
    }

    return res.status(200).json({
      success: true,
      data: latest,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to retrieve historical telemetry for charting and time-series reports.
 * GET /api/telemetry/:sensorId/history
 */
const getHistory = async (req, res, next) => {
  try {
    const { sensorId } = req.params;
    const { deviceId, startDate, endDate, limit, sort } = req.query;

    const result = await telemetryService.getHistoricalTelemetry(sensorId, {
      deviceId,
      startDate,
      endDate,
      limit,
      sort,
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to retrieve telemetry by sensorId.
 * GET /api/telemetry/:sensorId
 */
const getBySensorId = async (req, res, next) => {
  try {
    const { sensorId } = req.params;
    const {
      deviceId,
      startDate,
      endDate,
      page,
      limit,
      sort,
      cursor,
      minTemperature,
      maxTemperature,
      minHumidity,
      maxHumidity,
      minPressure,
      maxPressure,
    } = req.query;

    const result = await telemetryService.getTelemetryBySensorId(sensorId, {
      deviceId,
      startDate,
      endDate,
      page,
      limit,
      sort,
      cursor,
      minTemperature,
      maxTemperature,
      minHumidity,
      maxHumidity,
      minPressure,
      maxPressure,
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to retrieve aggregated telemetry statistics.
 * GET /api/telemetry/stats
 */
const getStats = async (req, res, next) => {
  try {
    const { deviceId, sensorId, startDate, endDate, interval } = req.query;

    const result = await telemetryService.getTelemetryStats({
      deviceId,
      sensorId,
      startDate,
      endDate,
      interval,
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to retrieve active device and sensor inventory summary.
 * GET /api/telemetry/devices
 */
const getDevices = async (req, res, next) => {
  try {
    const { deviceId } = req.query;
    const result = await telemetryService.getDeviceSummary({ deviceId });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to retrieve aggregated statistics for a specific sensorId.
 * GET /api/telemetry/:sensorId/stats
 */
const getSensorStats = async (req, res, next) => {
  try {
    const { sensorId } = req.params;
    const { deviceId, startDate, endDate, interval } = req.query;

    const result = await telemetryService.getTelemetryStats({
      deviceId,
      sensorId,
      startDate,
      endDate,
      interval,
    });

    return res.status(200).json({
      success: true,
      sensorId,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Streams live telemetry events (or threshold alerts) over Server-Sent Events (SSE).
 * GET /api/telemetry/stream
 */
const streamTelemetry = (req, res, next) => {
  try {
    const {
      sensorId,
      deviceId,
      alertsOnly,
      metric = "temperature",
      threshold = "50",
      operator = ">",
    } = req.query;

    const isAlertsOnly = String(alertsOnly || "").toLowerCase() === "true";
    const parsedThreshold = Number(threshold);
    if (isAlertsOnly && !Number.isFinite(parsedThreshold)) {
      return res.status(400).json({
        success: false,
        error: "ValidationError",
        message: "Query parameter 'threshold' must be a valid finite number",
      });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    if (typeof res.flushHeaders === "function") {
      res.flushHeaders();
    }

    let source$ = isAlertsOnly
      ? telemetryStream.getMetricThresholdStream(metric, parsedThreshold, operator)
      : telemetryStream.getTelemetryStream();

    if (sensorId) {
      const targetSensor = String(sensorId).trim();
      source$ = source$.pipe(filter((ev) => ev.sensorId === targetSensor));
    }
    if (deviceId) {
      const targetDevice = String(deviceId).trim();
      source$ = source$.pipe(filter((ev) => ev.deviceId === targetDevice));
    }

    const eventName = isAlertsOnly ? "alert" : "telemetry";
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        status: "connected",
        mode: isAlertsOnly ? "alerts" : "telemetry",
        sensorId: sensorId || null,
        deviceId: deviceId || null,
      })}\n\n`
    );

    const subscription = source$.subscribe({
      next: (payload) => {
        if (!res.writableEnded) {
          res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
        }
      },
      complete: () => {
        if (!res.writableEnded) {
          res.end();
        }
      },
    });

    req.on("close", () => {
      subscription.unsubscribe();
      if (!res.writableEnded) {
        res.end();
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Returns live RxJS stream subscriber and throughput counters.
 * GET /api/telemetry/stream/stats
 */
const getStreamMetrics = (req, res) => {
  return res.status(200).json({
    success: true,
    ...telemetryStream.getStreamStats(),
  });
};

/**
 * Evaluates the latest telemetry reading for a sensor against threshold rules.
 * GET /api/telemetry/:sensorId/evaluate
 */
const evaluateSensor = async (req, res, next) => {
  try {
    const { sensorId } = req.params;
    const { deviceId } = req.query;
    const customThresholds = parseThresholdQueryBounds(req.query);

    const result = await telemetryService.evaluateSensorLatest(sensorId, {
      deviceId,
      customThresholds,
    });

    if (!result) {
      return res.status(404).json({
        success: false,
        error: "NotFoundError",
        message: `No telemetry readings found for sensor '${sensorId}'`,
      });
    }

    return res.status(200).json({
      success: true,
      sensorId,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to export filtered telemetry readings in JSON or CSV format.
 * GET /api/telemetry/export
 */
const exportData = async (req, res, next) => {
  try {
    const { format, deviceId, sensorId, startDate, endDate, limit, sort } = req.query;

    const result = await telemetryService.exportTelemetry({
      format,
      deviceId,
      sensorId,
      startDate,
      endDate,
      limit,
      sort,
    });

    if (result.format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="telemetry-export.csv"'
      );
      return res.status(200).send(result.content);
    }

    return res.status(200).json({
      success: true,
      count: result.count,
      data: result.data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to purge expired telemetry readings based on retention cutoff.
 * DELETE /api/telemetry/cleanup
 */
const cleanupTelemetry = async (req, res, next) => {
  try {
    const { beforeDate, retentionDays, deviceId, sensorId } = req.query;

    const result = await telemetryService.purgeTelemetry({
      beforeDate,
      retentionDays,
      deviceId,
      sensorId,
    });

    return res.status(200).json({
      success: true,
      message: "Telemetry cleanup completed successfully",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to delete telemetry readings for a specific sensorId.
 * DELETE /api/telemetry/:sensorId
 */
const deleteBySensorId = async (req, res, next) => {
  try {
    const { sensorId } = req.params;
    const { deviceId } = req.query;

    const result = await telemetryService.deleteSensorTelemetry(sensorId, {
      deviceId,
    });

    return res.status(200).json({
      success: true,
      message: `Deleted telemetry readings for sensor '${result.sensorId}'`,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  ingestReading,
  ingestBulk,
  getAllTelemetry,
  getBySensorId,
  getLatest,
  getHistory,
  getStats,
  getDevices,
  getSensorStats,
  streamTelemetry,
  getStreamMetrics,
  evaluateSensor,
  exportData,
  cleanupTelemetry,
  deleteBySensorId,
};
