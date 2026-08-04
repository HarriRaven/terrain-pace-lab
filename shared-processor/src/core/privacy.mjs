import { fail } from "./errors.mjs";
import { SURFACES } from "./util.mjs";

export const DERIVED_SCHEMA_VERSION = "tpl_chunk_table_v1";
export const ALLOWED_COLUMNS = Object.freeze([
  "contribution_id", "athlete_id", "activity_id", "activity_sequence",
  "consent_version", "pipeline_version", "source_checksum",
  "deletion_eligible", "derived_schema_version", "chunk_id", "chunk_order",
  "chunk_key", "start_distance_m", "end_distance_m", "distance_m",
  "start_offset_s", "end_offset_s", "duration_s", "mean_speed_m_s",
  "start_speed_m_s", "end_speed_m_s", "delta_speed_m_s",
  "net_acceleration_m_s2", "mean_acceleration_m_s2",
  "mean_abs_acceleration_m_s2", "mean_positive_acceleration_m_s2",
  "mean_hr", "mean_power_w", "mean_cadence", "mean_cadence_spm",
  "mean_temp_c", "mean_vertical_oscillation_cm",
  "mean_ground_contact_time_ms", "mean_ground_contact_time_percent",
  "mean_vertical_ratio_pct", "mean_ground_contact_balance_pct",
  "mean_step_length_m", "mean_stride_length_m", "power_available_fraction",
  "dynamics_available_fraction", "mean_altitude_m", "start_altitude_m",
  "end_altitude_m", "mean_grade_pct", "observed_pace_sec_per_km",
  "dominant_surface_chunk", "technicality_chunk", "tarmac", "gravel",
  "hard_trail", "wet_grass", "mud", "sand", "downhill_flag",
  "uphill_flag", "shoe_type", "has_valid_power", "has_running_dynamics",
  "has_valid_speed", "has_valid_grade", "has_valid_hr",
  "has_valid_technicality", "has_valid_osm", "terrain_hr_eligible",
  "known_shoe_eligible", "distance_for_progress", "activity_distance_m",
  "cumulative_distance_m", "route_progress", "mean_hr_lag_1",
  "mean_hr_lag_2", "mean_power_lag_1", "mean_speed_lag_1",
  "sensor_era_proxy"
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256 = /^[0-9a-f]{64}$/;
const SAFE_LABEL = /^[A-Za-z0-9_.:-]+$/;

export function validateManifest(manifest) {
  const valid = manifest && UUID.test(manifest.contribution_id || "") &&
    UUID.test(manifest.athlete_id || "") && SHA256.test(manifest.source_checksum || "") &&
    [manifest.shoe_type, manifest.consent_version, manifest.pipeline_version]
      .every((value) => typeof value === "string" && value.length > 0 && value.length <= 120 && SAFE_LABEL.test(value));
  if (!valid) fail("invalid_input");
  return manifest;
}

function finiteOrNull(value) {
  return Number.isFinite(value) ? value : null;
}

function lag(rows, field, index, distance) {
  return index >= distance ? rows[index - distance][field] : null;
}

export function createPrivateRows(chunks, manifest) {
  validateManifest(manifest);
  const origin = chunks.map((chunk) => chunk.startTime?.getTime()).filter(Number.isFinite).sort((a, b) => a - b)[0] ?? null;
  const baseRows = chunks.map((chunk, index) => {
    const mix = chunk.surfaceMix || Object.fromEntries(SURFACES.map((surface) => [surface, 0]));
    const distanceM = finiteOrNull(chunk.legacyDistanceM);
    return {
      contribution_id: manifest.contribution_id,
      athlete_id: manifest.athlete_id,
      activity_id: manifest.contribution_id,
      activity_sequence: Number.isInteger(manifest.activity_sequence) ? manifest.activity_sequence : null,
      consent_version: manifest.consent_version,
      pipeline_version: manifest.pipeline_version,
      source_checksum: manifest.source_checksum,
      deletion_eligible: true,
      derived_schema_version: DERIVED_SCHEMA_VERSION,
      chunk_id: chunk.chunkId,
      chunk_order: index + 1,
      chunk_key: `${manifest.contribution_id}__${index + 1}`,
      start_distance_m: finiteOrNull(chunk.startDistanceM),
      end_distance_m: finiteOrNull(chunk.endDistanceM),
      distance_m: distanceM,
      start_offset_s: origin === null || !chunk.startTime ? null : (chunk.startTime.getTime() - origin) / 1000,
      end_offset_s: origin === null || !chunk.endTime ? null : (chunk.endTime.getTime() - origin) / 1000,
      duration_s: finiteOrNull(chunk.durationS),
      mean_speed_m_s: finiteOrNull(chunk.meanSpeedMS),
      start_speed_m_s: finiteOrNull(chunk.startSpeedMS),
      end_speed_m_s: finiteOrNull(chunk.endSpeedMS),
      delta_speed_m_s: finiteOrNull(chunk.deltaSpeedMS),
      net_acceleration_m_s2: finiteOrNull(chunk.netAccelerationMS2),
      mean_acceleration_m_s2: finiteOrNull(chunk.meanAccelerationMS2),
      mean_abs_acceleration_m_s2: finiteOrNull(chunk.meanAbsAccelerationMS2),
      mean_positive_acceleration_m_s2: finiteOrNull(chunk.meanPositiveAccelerationMS2),
      mean_hr: finiteOrNull(chunk.meanHeartRate),
      mean_power_w: finiteOrNull(chunk.meanPowerW),
      mean_cadence: finiteOrNull(chunk.meanCadence),
      mean_cadence_spm: finiteOrNull(chunk.meanCadenceSpm),
      mean_temp_c: finiteOrNull(chunk.meanTemperatureC),
      mean_vertical_oscillation_cm: finiteOrNull(chunk.meanVerticalOscillationCm),
      mean_ground_contact_time_ms: finiteOrNull(chunk.meanGroundContactTimeMs),
      mean_ground_contact_time_percent: finiteOrNull(chunk.meanGroundContactTimePercent),
      mean_vertical_ratio_pct: finiteOrNull(chunk.meanVerticalRatioPct),
      mean_ground_contact_balance_pct: finiteOrNull(chunk.meanGroundContactBalancePct),
      mean_step_length_m: finiteOrNull(chunk.meanStepLengthM),
      mean_stride_length_m: finiteOrNull(chunk.meanStrideLengthM),
      power_available_fraction: finiteOrNull(chunk.powerAvailableFraction),
      dynamics_available_fraction: finiteOrNull(chunk.dynamicsAvailableFraction),
      mean_altitude_m: finiteOrNull(chunk.meanAltitudeM),
      start_altitude_m: finiteOrNull(chunk.startAltitudeM),
      end_altitude_m: finiteOrNull(chunk.endAltitudeM),
      mean_grade_pct: finiteOrNull(chunk.gradePct),
      observed_pace_sec_per_km: finiteOrNull(chunk.observedPaceSecPerKm),
      dominant_surface_chunk: chunk.dominantSurface,
      technicality_chunk: finiteOrNull(chunk.technicality),
      ...Object.fromEntries(SURFACES.map((surface) => [surface, finiteOrNull(mix[surface])])),
      downhill_flag: Number.isFinite(chunk.gradePct) ? chunk.gradePct < -8 : false,
      uphill_flag: Number.isFinite(chunk.gradePct) ? chunk.gradePct > 8 : false,
      shoe_type: manifest.shoe_type,
      has_valid_power: Number.isFinite(chunk.meanPowerW) && chunk.meanPowerW >= 30 && chunk.meanPowerW <= 1200,
      has_running_dynamics: [chunk.meanCadenceSpm, chunk.meanVerticalOscillationCm,
        chunk.meanGroundContactTimeMs, chunk.meanVerticalRatioPct, chunk.meanStrideLengthM].every(Number.isFinite),
      has_valid_speed: Number.isFinite(chunk.meanSpeedMS) && chunk.meanSpeedMS >= 0.3 && chunk.meanSpeedMS <= 12,
      has_valid_grade: Number.isFinite(chunk.gradePct) && chunk.gradePct >= -60 && chunk.gradePct <= 60,
      has_valid_hr: Number.isFinite(chunk.meanHeartRate) && chunk.meanHeartRate >= 30 && chunk.meanHeartRate <= 230,
      has_valid_technicality: Number.isFinite(chunk.technicality) && chunk.technicality >= 0 && chunk.technicality <= 2.5,
      distance_for_progress: Number.isFinite(distanceM) && distanceM > 0 ? distanceM : 0
    };
  });

  const activityDistanceM = baseRows.reduce((sum, row) => sum + row.distance_for_progress, 0);
  let cumulativeDistanceM = 0;
  const anyPower = baseRows.some((row) => row.has_valid_power);
  const anyDynamics = baseRows.some((row) => row.has_running_dynamics);
  const sensorEraProxy = anyPower && anyDynamics ? "power_and_dynamics" : anyPower ? "power_only" : anyDynamics ? "dynamics_only" : "basic";
  const rows = baseRows.map((row, index) => {
    cumulativeDistanceM += row.distance_for_progress;
    row.has_valid_osm = SURFACES.includes(row.dominant_surface_chunk) && row.has_valid_technicality;
    row.terrain_hr_eligible = row.has_valid_hr && row.has_valid_speed && row.has_valid_grade && row.has_valid_osm;
    row.known_shoe_eligible = row.shoe_type !== "unknown" && row.has_valid_speed && row.has_valid_grade && row.has_valid_osm &&
      (row.has_valid_hr || row.has_valid_power);
    row.activity_distance_m = activityDistanceM;
    row.cumulative_distance_m = cumulativeDistanceM;
    row.route_progress = activityDistanceM > 0
      ? Math.min(1, Math.max(0, (cumulativeDistanceM - 0.5 * row.distance_for_progress) / activityDistanceM))
      : null;
    row.mean_hr_lag_1 = lag(baseRows, "mean_hr", index, 1);
    row.mean_hr_lag_2 = lag(baseRows, "mean_hr", index, 2);
    row.mean_power_lag_1 = lag(baseRows, "mean_power_w", index, 1);
    row.mean_speed_lag_1 = lag(baseRows, "mean_speed_m_s", index, 1);
    row.sensor_era_proxy = sensorEraProxy;
    return Object.fromEntries(ALLOWED_COLUMNS.map((column) => [column, row[column] ?? null]));
  });
  assertPrivateRows(rows);
  return rows;
}

export function assertPrivateRows(rows) {
  if (!Array.isArray(rows) || !rows.length) fail("privacy_check_failed");
  const forbiddenValue = /(\.fit(?:\.gz)?(?:\s|$))|(?:[A-Za-z]:[\\/])|(?:\/(?:home|root|users|workspace|tmp)\/)|(?:\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2})/i;
  for (const row of rows) {
    const keys = Object.keys(row);
    if (keys.length !== ALLOWED_COLUMNS.length || keys.some((key, index) => key !== ALLOWED_COLUMNS[index])) fail("privacy_check_failed");
    for (const value of Object.values(row)) {
      if (value instanceof Date || (typeof value === "string" && forbiddenValue.test(value))) fail("privacy_check_failed");
    }
  }
  return true;
}
