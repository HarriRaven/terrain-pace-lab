import FitParser from "fit-file-parser";
import pako from "pako";
import { fail } from "./errors.mjs";
import { finiteNumber, firstValue, semicircleCoordinate, toDate } from "./util.mjs";

function extractRecords(parsed) {
  if (Array.isArray(parsed?.records) && parsed.records.length) return parsed.records;
  const records = [];
  const sessions = parsed?.sessions || parsed?.activity?.sessions || [];
  for (const session of sessions) {
    for (const lap of session.laps || []) records.push(...(lap.records || []));
  }
  for (const lap of parsed?.laps || []) records.push(...(lap.records || []));
  return records;
}

function extractLaps(parsed) {
  if (Array.isArray(parsed?.laps) && parsed.laps.length) return parsed.laps;
  const laps = [];
  const sessions = parsed?.sessions || parsed?.activity?.sessions || [];
  for (const session of sessions) laps.push(...(session.laps || []));
  return laps;
}

function normaliseLaps(parsed) {
  let cumulativeDistanceM = 0;
  return extractLaps(parsed).map((lap, index) => {
    const distanceM = finiteNumber(firstValue(lap, [
      "total_distance", "totalDistance", "distance", "distance_m"
    ]));
    const timerTimeS = finiteNumber(firstValue(lap, [
      "total_timer_time", "totalTimerTime", "timer_time", "timerTime"
    ]));
    const elapsedTimeS = finiteNumber(firstValue(lap, [
      "total_elapsed_time", "totalElapsedTime", "elapsed_time", "elapsedTime"
    ]));
    const observedTimeS = timerTimeS > 0 ? timerTimeS : elapsedTimeS > 0 ? elapsedTimeS : null;
    const startM = cumulativeDistanceM;
    if (distanceM > 0) cumulativeDistanceM += distanceM;
    return {
      lapNumber: index + 1,
      distanceM,
      observedTimeS,
      startM,
      endM: cumulativeDistanceM,
      trigger: firstValue(lap, ["lap_trigger", "lapTrigger", "trigger"]) || "",
      intensity: firstValue(lap, ["intensity", "lap_intensity", "lapIntensity"]) || ""
    };
  }).filter((lap) => Number.isFinite(lap.distanceM) && lap.distanceM > 0);
}

function normaliseCadence(record) {
  const cadence = finiteNumber(firstValue(record, ["cadence", "run_cadence", "runCadence"]));
  const fractional = finiteNumber(firstValue(record, ["fractional_cadence", "fractionalCadence"])) || 0;
  if (!Number.isFinite(cadence)) return { cadence: null, cadenceSpm: null };
  const combined = cadence + fractional;
  return {
    cadence: combined,
    cadenceSpm: combined > 0 && combined < 130 ? combined * 2 : combined
  };
}

function normaliseDynamics(record) {
  const cadence = normaliseCadence(record);
  const verticalOscillationMm = finiteNumber(
    firstValue(record, ["vertical_oscillation", "verticalOscillation"])
  );
  return {
    ...cadence,
    verticalOscillationCm: Number.isFinite(verticalOscillationMm)
      ? verticalOscillationMm / 10
      : finiteNumber(firstValue(record, ["vertical_oscillation_cm", "verticalOscillationCm"])),
    groundContactTimeMs: finiteNumber(
      firstValue(record, ["stance_time", "stanceTime", "ground_contact_time", "groundContactTime"])
    ),
    groundContactTimePercent: finiteNumber(
      firstValue(record, ["stance_time_percent", "stanceTimePercent", "ground_contact_time_percent", "groundContactTimePercent"])
    ),
    verticalRatioPct: finiteNumber(firstValue(record, ["vertical_ratio", "verticalRatio"])),
    groundContactBalancePct: finiteNumber(
      firstValue(record, ["stance_time_balance", "stanceTimeBalance", "ground_contact_balance", "groundContactBalance"])
    ),
    stepLengthM: finiteNumber(firstValue(record, ["step_length", "stepLength"])),
    strideLengthM: finiteNumber(firstValue(record, ["stride_length", "strideLength"]))
  };
}

export async function parseFitActivityBytes(input) {
  try {
    let bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes[0] === 31 && bytes[1] === 139) bytes = pako.ungzip(bytes);
    const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const parsed = await new FitParser({
      force: true,
      speedUnit: "m/s",
      lengthUnit: "m",
      temperatureUnit: "celsius",
      elapsedRecordField: true,
      mode: "list"
    }).parseAsync(arrayBuffer);
    const sourceRecords = extractRecords(parsed);
    if (!sourceRecords.length) fail("no_record_tables");

    const records = sourceRecords.map((record, sourceIndex) => ({
      sourceIndex,
      timestamp: toDate(firstValue(record, ["timestamp", "time_created", "timeCreated"])),
      latitude: semicircleCoordinate(firstValue(record, ["position_lat", "positionLat", "latitude"])),
      longitude: semicircleCoordinate(firstValue(record, ["position_long", "positionLong", "longitude"])),
      altitudeM: finiteNumber(firstValue(record, ["enhanced_altitude", "enhancedAltitude", "altitude", "altitude_m"])),
      rawDistanceM: finiteNumber(firstValue(record, ["enhanced_distance", "enhancedDistance", "distance", "distance_m"])),
      heartRate: finiteNumber(firstValue(record, ["heart_rate", "heartRate"])),
      powerW: finiteNumber(firstValue(record, ["power", "power_w", "powerW"])),
      temperatureC: finiteNumber(firstValue(record, ["temperature", "temperature_c", "temperatureC"])),
      rawSpeedMS: finiteNumber(firstValue(record, ["enhanced_speed", "enhancedSpeed", "speed", "speed_m_s"])),
      ...normaliseDynamics(record)
    }));
    return { records, laps: normaliseLaps(parsed) };
  } catch (error) {
    if (error?.name === "SafeProcessingError") throw error;
    fail("invalid_fit", error);
  }
}

export async function parseFitBytes(input) {
  return (await parseFitActivityBytes(input)).records;
}
