const express = require("express");
const router = express.Router();
const validateTelemetry = require("../middleware/validateTelemetry");
const { validateBulkTelemetry } = require("../middleware/validateTelemetry");
const telemetryController = require("../controllers/telemetryController");

// POST /api/telemetry/bulk - Ingest readings in bulk
router.post("/bulk", validateBulkTelemetry, telemetryController.ingestBulk);

// POST /api/telemetry - Ingest a single telemetry reading
router.post("/", validateTelemetry, telemetryController.ingestReading);

// GET /api/telemetry/stream/stats - Live RxJS stream counters
router.get("/stream/stats", telemetryController.getStreamMetrics);

// GET /api/telemetry/stream - Real-time Server-Sent Events (SSE) telemetry feed
router.get("/stream", telemetryController.streamTelemetry);

// GET /api/telemetry/stats - Aggregated metric analytics & bucketed rollups
router.get("/stats", telemetryController.getStats);

// GET /api/telemetry/devices - Active device & sensor inventory summary
router.get("/devices", telemetryController.getDevices);

// GET /api/telemetry/export - Export telemetry readings as CSV or JSON
router.get("/export", telemetryController.exportData);

// DELETE /api/telemetry/cleanup - Purge telemetry older than retention cutoff
router.delete("/cleanup", telemetryController.cleanupTelemetry);

// GET /api/telemetry - Retrieve telemetry readings with filtering & pagination
router.get("/", telemetryController.getAllTelemetry);

// GET /api/telemetry/:sensorId/latest - Retrieve the latest reading for a sensor
router.get("/:sensorId/latest", telemetryController.getLatest);

// GET /api/telemetry/:sensorId/history - Retrieve historical readings for a sensor
router.get("/:sensorId/history", telemetryController.getHistory);

// GET /api/telemetry/:sensorId/stats - Aggregated analytics for a specific sensor
router.get("/:sensorId/stats", telemetryController.getSensorStats);

// GET /api/telemetry/:sensorId/evaluate - Evaluate latest sensor reading against threshold rules
router.get("/:sensorId/evaluate", telemetryController.evaluateSensor);

// GET /api/telemetry/:sensorId - Retrieve telemetry for a specific sensor
router.get("/:sensorId", telemetryController.getBySensorId);

// DELETE /api/telemetry/:sensorId - Delete all telemetry for a specific sensor
router.delete("/:sensorId", telemetryController.deleteBySensorId);

module.exports = router;
