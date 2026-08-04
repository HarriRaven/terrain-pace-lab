import { fail } from "./errors.mjs";
import { haversineMetres, median } from "./util.mjs";

function hasValidCoordinate(point) {
  return Number.isFinite(point.latitude) && Number.isFinite(point.longitude) &&
    point.latitude > -90 && point.latitude < 90 &&
    point.longitude > -180 && point.longitude < 180;
}

export function normaliseRouteRecordsWithReport(records) {
  const coordinateCandidates = records.filter(hasValidCoordinate);
  const invalidCoordinateCount = records.length - coordinateCandidates.length;
  const nullIslandCount = coordinateCandidates.filter((point) =>
    Math.abs(point.latitude) < 1e-7 && Math.abs(point.longitude) < 1e-7).length;
  const valid = coordinateCandidates
    .filter((point) => Math.abs(point.latitude) >= 1e-7 || Math.abs(point.longitude) >= 1e-7)
    .sort((a, b) => a.timestamp && b.timestamp
      ? a.timestamp - b.timestamp
      : a.sourceIndex - b.sourceIndex);

  const isolated = new Set();
  if (valid.length >= 3) {
    const gap = (left, right) => haversineMetres(left.longitude, left.latitude, right.longitude, right.latitude);
    if (gap(valid[0], valid[1]) > 20000 && gap(valid[1], valid[2]) < 2000) isolated.add(0);
    for (let index = 1; index < valid.length - 1; index += 1) {
      const previousGap = gap(valid[index - 1], valid[index]);
      const nextGap = gap(valid[index], valid[index + 1]);
      const bridgeGap = gap(valid[index - 1], valid[index + 1]);
      if (
        previousGap > 5000 && nextGap > 5000 && bridgeGap < 2000 &&
        bridgeGap < 0.2 * Math.min(previousGap, nextGap)
      ) isolated.add(index);
    }
    const last = valid.length - 1;
    if (gap(valid[last - 1], valid[last]) > 20000 && gap(valid[last - 2], valid[last - 1]) < 2000) {
      isolated.add(last);
    }
  }

  const route = valid.filter((_, index) => !isolated.has(index));
  if (route.length < 2) fail("track_too_short");

  const rawDistances = route.map((point) => point.rawDistanceM).filter(Number.isFinite);
  const usesFitDistance = rawDistances.length >= Math.max(2, route.length * 0.5) &&
    Math.max(...rawDistances) - Math.min(...rawDistances) > 25;
  const originDistance = usesFitDistance ? rawDistances[0] : 0;
  let gpsDistance = 0;
  let previousDistance = 0;

  for (let index = 0; index < route.length; index += 1) {
    const point = route[index];
    if (index > 0) {
      const previous = route[index - 1];
      gpsDistance += haversineMetres(previous.longitude, previous.latitude, point.longitude, point.latitude);
    }
    const fitDistance = usesFitDistance && Number.isFinite(point.rawDistanceM)
      ? Math.max(0, point.rawDistanceM - originDistance)
      : null;
    point.distanceM = fitDistance === null ? gpsDistance : Math.max(previousDistance, fitDistance);
    previousDistance = point.distanceM;
    if (index === 0) {
      point.deltaDistanceM = null;
      point.deltaTimeS = null;
      point.speedMS = Number.isFinite(point.rawSpeedMS) ? point.rawSpeedMS : null;
      point.paceSecPerKm = point.speedMS > 0 ? 1000 / point.speedMS : null;
      point.accelerationMS2 = null;
      continue;
    }
    const previous = route[index - 1];
    point.deltaDistanceM = point.distanceM - previous.distanceM;
    point.deltaTimeS = point.timestamp && previous.timestamp
      ? (point.timestamp - previous.timestamp) / 1000
      : null;
    const calculatedSpeed = point.deltaDistanceM > 0 && point.deltaTimeS > 0
      ? point.deltaDistanceM / point.deltaTimeS
      : null;
    point.speedMS = Number.isFinite(point.rawSpeedMS) && point.rawSpeedMS >= 0
      ? point.rawSpeedMS
      : calculatedSpeed;
    point.paceSecPerKm = point.speedMS > 0 ? 1000 / point.speedMS : null;
    point.accelerationMS2 = Number.isFinite(point.speedMS) && Number.isFinite(previous.speedMS) && point.deltaTimeS > 0
      ? (point.speedMS - previous.speedMS) / point.deltaTimeS
      : null;
  }

  if (!Number.isFinite(route.at(-1).distanceM) || route.at(-1).distanceM < 50) fail("track_too_short");
  return {
    route,
    report: {
      invalidCoordinateCount,
      nullIslandCount,
      isolatedCoordinateCount: isolated.size
    }
  };
}

export function normaliseRouteRecords(records) {
  return normaliseRouteRecordsWithReport(records).route;
}

export function interpolateAtDistance(records, targetDistanceM, field) {
  const index = records.findIndex((point) => point.distanceM >= targetDistanceM);
  if (index <= 0) return records[Math.max(0, index)]?.[field] ?? null;
  if (index === -1) return records.at(-1)?.[field] ?? null;
  const lower = records[index - 1];
  const upper = records[index];
  const lowerValue = lower[field] instanceof Date ? lower[field].getTime() : lower[field];
  const upperValue = upper[field] instanceof Date ? upper[field].getTime() : upper[field];
  if (!Number.isFinite(lowerValue) || !Number.isFinite(upperValue)) return null;
  const span = upper.distanceM - lower.distanceM;
  const fraction = span > 0 ? (targetDistanceM - lower.distanceM) / span : 0;
  const result = lowerValue + (upperValue - lowerValue) * fraction;
  return lower[field] instanceof Date ? new Date(result) : result;
}

export function buildDistanceChunks(records, chunkDistanceM = 100) {
  const totalDistanceM = records.at(-1).distanceM;
  const chunks = [];
  const chunkCount = Math.ceil(totalDistanceM / chunkDistanceM);
  for (let chunkId = 0; chunkId < chunkCount; chunkId += 1) {
    const startDistanceM = chunkId * chunkDistanceM;
    const endDistanceM = Math.min((chunkId + 1) * chunkDistanceM, totalDistanceM);
    const exactDistanceM = endDistanceM - startDistanceM;
    if (exactDistanceM < chunkDistanceM * 0.5) continue;
    const points = records.filter((point) => point.distanceM >= startDistanceM && point.distanceM <= endDistanceM);
    if (!points.length) continue;
    const startTime = interpolateAtDistance(records, startDistanceM, "timestamp");
    const endTime = interpolateAtDistance(records, endDistanceM, "timestamp");
    const durationS = startTime && endTime ? (endTime - startTime) / 1000 : null;
    const startAltitudeM = interpolateAtDistance(records, startDistanceM, "altitudeM");
    const endAltitudeM = interpolateAtDistance(records, endDistanceM, "altitudeM");
    const gradePct = Number.isFinite(startAltitudeM) && Number.isFinite(endAltitudeM)
      ? 100 * (endAltitudeM - startAltitudeM) / exactDistanceM
      : null;
    const sampleEvery = Math.max(1, Math.floor(points.length / 5));
    const samples = points.filter((_, index) => index % sampleEvery === 0);
    if (samples.at(-1) !== points.at(-1)) samples.push(points.at(-1));
    const legacyPoints = records.filter((point) =>
      point.distanceM >= startDistanceM && point.distanceM < endDistanceM);
    const legacyDistancePoints = legacyPoints.length ? legacyPoints : points;
    const firstDistance = Math.min(...legacyDistancePoints.map((point) => point.distanceM));
    const lastDistance = Math.max(...legacyDistancePoints.map((point) => point.distanceM));
    const legacyDistanceM = Math.max(0, lastDistance - firstDistance);
    const startSpeedMS = interpolateAtDistance(records, startDistanceM, "speedMS");
    const endSpeedMS = interpolateAtDistance(records, endDistanceM, "speedMS");
    const accelerations = points.map((point) => point.accelerationMS2);
    const dynamicsComplete = points.map((point) =>
      [point.cadenceSpm, point.verticalOscillationCm, point.groundContactTimeMs,
        point.verticalRatioPct, point.strideLengthM].every(Number.isFinite));

    chunks.push({
      chunkId,
      points,
      samples,
      startDistanceM,
      endDistanceM,
      exactDistanceM,
      distanceM: exactDistanceM,
      legacyDistanceM,
      startTime,
      endTime,
      durationS,
      meanSpeedMS: median(points.map((point) => point.speedMS)),
      startSpeedMS,
      endSpeedMS,
      deltaSpeedMS: Number.isFinite(startSpeedMS) && Number.isFinite(endSpeedMS) ? endSpeedMS - startSpeedMS : null,
      netAccelerationMS2: Number.isFinite(startSpeedMS) && Number.isFinite(endSpeedMS) && durationS > 0
        ? (endSpeedMS - startSpeedMS) / durationS
        : null,
      meanAccelerationMS2: median(accelerations),
      meanAbsAccelerationMS2: median(accelerations.filter(Number.isFinite).map(Math.abs)),
      meanPositiveAccelerationMS2: median(accelerations.filter((value) => Number.isFinite(value) && value > 0)),
      observedPaceSecPerKm: median(points.map((point) => point.paceSecPerKm)),
      meanHeartRate: median(points.map((point) => point.heartRate)),
      meanPowerW: median(points.map((point) => point.powerW)),
      meanCadence: median(points.map((point) => point.cadence)),
      meanCadenceSpm: median(points.map((point) => point.cadenceSpm)),
      meanTemperatureC: median(points.map((point) => point.temperatureC)),
      meanVerticalOscillationCm: median(points.map((point) => point.verticalOscillationCm)),
      meanGroundContactTimeMs: median(points.map((point) => point.groundContactTimeMs)),
      meanGroundContactTimePercent: median(points.map((point) => point.groundContactTimePercent)),
      meanVerticalRatioPct: median(points.map((point) => point.verticalRatioPct)),
      meanGroundContactBalancePct: median(points.map((point) => point.groundContactBalancePct)),
      meanStepLengthM: median(points.map((point) => point.stepLengthM)),
      meanStrideLengthM: median(points.map((point) => point.strideLengthM)),
      powerAvailableFraction: points.filter((point) => Number.isFinite(point.powerW)).length / points.length,
      dynamicsAvailableFraction: dynamicsComplete.filter(Boolean).length / points.length,
      meanAltitudeM: median(points.map((point) => point.altitudeM)),
      startAltitudeM,
      endAltitudeM,
      gradePct
    });
  }
  const eligible = chunks.filter((chunk) => Number.isFinite(chunk.gradePct) && Number.isFinite(chunk.observedPaceSecPerKm));
  if (!eligible.length) fail("no_valid_chunks");
  return eligible;
}
