/**
 * Rule-threshold evaluator aligned with NexusFlow Rule Engine defaults.
 * Provides consistent NORMAL / ABNORMAL verdicts for incoming sensor metrics.
 */

const NORMAL = "NORMAL";
const ABNORMAL = "ABNORMAL";

const DEFAULT_THRESHOLDS = {
  temperature: { min: 0.0, max: 50.0, unit: "C" },
  humidity: { min: 30.0, max: 70.0, unit: "%" },
};

/**
 * Evaluates a single numeric metric reading against configured min/max bounds.
 *
 * @param {string} metric
 * @param {number} value
 * @param {{ min: number, max: number, unit?: string }} bounds
 * @returns {object}
 */
const evaluateMetric = (metric, value, bounds) => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return {
      metric,
      status: ABNORMAL,
      normal: false,
      value,
      min: bounds.min,
      max: bounds.max,
      unit: bounds.unit || null,
      reason: "invalid numeric value",
    };
  }

  if (bounds.min !== undefined && value < bounds.min) {
    return {
      metric,
      status: ABNORMAL,
      normal: false,
      value,
      min: bounds.min,
      max: bounds.max,
      unit: bounds.unit || null,
      reason: "below minimum threshold",
    };
  }

  if (bounds.max !== undefined && value > bounds.max) {
    return {
      metric,
      status: ABNORMAL,
      normal: false,
      value,
      min: bounds.min,
      max: bounds.max,
      unit: bounds.unit || null,
      reason: "above maximum threshold",
    };
  }

  return {
    metric,
    status: NORMAL,
    normal: true,
    value,
    min: bounds.min,
    max: bounds.max,
    unit: bounds.unit || null,
    reason: "within configured threshold",
  };
};

/**
 * Evaluates all rule-configured measurements in a reading payload.
 *
 * @param {object|Map} [measurements={}]
 * @param {object} [customThresholds={}] - Per-metric overrides e.g. { temperature: { min: 10, max: 45 } }
 * @returns {{ status: string, normal: boolean, evaluatedCount: number, results: object, breaches: Array<object> }}
 */
const evaluateMeasurements = (measurements = {}, customThresholds = {}) => {
  const entries =
    measurements instanceof Map
      ? Array.from(measurements.entries())
      : Object.entries(measurements || {});

  const mergedRules = {};
  for (const [metric, bounds] of Object.entries(DEFAULT_THRESHOLDS)) {
    mergedRules[metric] = { ...bounds };
  }
  for (const [metric, override] of Object.entries(customThresholds || {})) {
    if (!override || typeof override !== "object") continue;
    const key = String(metric).trim().toLowerCase();
    const base = mergedRules[key] || { min: undefined, max: undefined, unit: null };
    mergedRules[key] = {
      min: override.min !== undefined ? Number(override.min) : base.min,
      max: override.max !== undefined ? Number(override.max) : base.max,
      unit: override.unit !== undefined ? override.unit : base.unit,
    };
  }

  const results = {};
  const breaches = [];

  for (const [rawKey, val] of entries) {
    const key = String(rawKey).trim().toLowerCase();
    const rule = mergedRules[key];
    if (!rule) continue;

    const verdict = evaluateMetric(key, val, rule);
    results[key] = verdict;
    if (verdict.status === ABNORMAL) {
      breaches.push(verdict);
    }
  }

  const status = breaches.length > 0 ? ABNORMAL : NORMAL;
  return {
    status,
    normal: status === NORMAL,
    evaluatedCount: Object.keys(results).length,
    results,
    breaches,
  };
};

module.exports = {
  NORMAL,
  ABNORMAL,
  DEFAULT_THRESHOLDS,
  evaluateMetric,
  evaluateMeasurements,
};
