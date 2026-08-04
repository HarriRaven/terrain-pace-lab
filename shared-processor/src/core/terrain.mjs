import { fail } from "./errors.mjs";
import { clamp, finiteNumber, SURFACES, surfaceMix } from "./util.mjs";

export function routeBbox(route, paddingDegrees = 0.02) {
  const points = route.filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
  if (!points.length) return null;
  return {
    south: Math.min(...points.map((point) => point.latitude)) - paddingDegrees,
    west: Math.min(...points.map((point) => point.longitude)) - paddingDegrees,
    north: Math.max(...points.map((point) => point.latitude)) + paddingDegrees,
    east: Math.max(...points.map((point) => point.longitude)) + paddingDegrees
  };
}

export function bboxIntersects(left, right) {
  return left.west <= right.east && left.east >= right.west &&
    left.south <= right.north && left.north >= right.south;
}

export function normaliseStaticWay(way, fallbackId) {
  const coordinates = way.geometry || way.coordinates || [];
  const geometry = [];
  for (const coordinate of coordinates) {
    const latitude = Array.isArray(coordinate) ? finiteNumber(coordinate[1]) : finiteNumber(coordinate?.lat);
    const longitude = Array.isArray(coordinate) ? finiteNumber(coordinate[0]) : finiteNumber(coordinate?.lon);
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) geometry.push({ lat: latitude, lon: longitude });
  }
  if (geometry.length < 2) return null;
  return {
    type: "way",
    id: String(way.id ?? way.osm_row_id ?? fallbackId),
    tags: way.tags || {
      highway: way.highway,
      surface: way.surface,
      tracktype: way.tracktype,
      smoothness: way.smoothness
    },
    geometry
  };
}

export async function loadStaticTerrainWays(route, terrainSource, maximumTiles = 80) {
  let index;
  try {
    index = await terrainSource.readIndex();
  } catch (error) {
    fail("terrain_unavailable", error);
  }
  if (!index || !Array.isArray(index.tiles)) fail("terrain_unavailable");
  const bbox = routeBbox(route);
  const selected = index.tiles.filter((tile) => bboxIntersects(tile, bbox));
  if (!selected.length || selected.length > maximumTiles) fail("terrain_unavailable");

  const ways = new Map();
  for (const tile of selected) {
    let payload;
    try {
      payload = await terrainSource.readTile(tile);
    } catch (error) {
      fail("terrain_tile_load_failed", error);
    }
    const sourceWays = payload?.ways || payload?.features || [];
    for (let indexInTile = 0; indexInTile < sourceWays.length; indexInTile += 1) {
      const way = normaliseStaticWay(sourceWays[indexInTile], `${tile.id}_${indexInTile}`);
      if (way) ways.set(way.id, way);
    }
  }
  if (!ways.size) fail("terrain_unavailable");
  return {
    ways: [...ways.values()],
    selectedTiles: selected.map((tile) => tile.id),
    coverage: index.coverage || [],
    tileIndexSchemaVersion: index.schemaVersion ?? null
  };
}

function projection(route) {
  const latitudeOrigin = route.reduce((sum, point) => sum + point.latitude, 0) / route.length;
  const longitudeOrigin = route.reduce((sum, point) => sum + point.longitude, 0) / route.length;
  const longitudeScale = Math.cos(latitudeOrigin * Math.PI / 180);
  return {
    forward(latitude, longitude) {
      return {
        x: (longitude - longitudeOrigin) * 111320 * longitudeScale,
        y: (latitude - latitudeOrigin) * 111320
      };
    }
  };
}

function headingDifference(left, right) {
  let difference = Math.abs(left - right) % Math.PI;
  if (difference > Math.PI / 2) difference = Math.PI - difference;
  return difference;
}

function pointToSegmentDistance(point, segment) {
  const dx = segment.x2 - segment.x1;
  const dy = segment.y2 - segment.y1;
  const lengthSquared = dx * dx + dy * dy;
  const fraction = lengthSquared === 0
    ? 0
    : clamp(((point.x - segment.x1) * dx + (point.y - segment.y1) * dy) / lengthSquared, 0, 1);
  const x = segment.x1 + fraction * dx;
  const y = segment.y1 + fraction * dy;
  return Math.hypot(point.x - x, point.y - y);
}

function buildSpatialIndex(ways, projector, cellSize = 100) {
  const grid = new Map();
  const segments = [];
  const add = (x, y, segmentIndex) => {
    const key = `${x},${y}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(segmentIndex);
  };
  for (const way of ways) {
    for (let index = 1; index < way.geometry.length; index += 1) {
      const start = projector.forward(way.geometry[index - 1].lat, way.geometry[index - 1].lon);
      const end = projector.forward(way.geometry[index].lat, way.geometry[index].lon);
      const segment = {
        wayId: way.id,
        tags: way.tags || {},
        x1: start.x,
        y1: start.y,
        x2: end.x,
        y2: end.y,
        heading: Math.atan2(end.y - start.y, end.x - start.x)
      };
      const segmentIndex = segments.push(segment) - 1;
      const minimumX = Math.floor(Math.min(start.x, end.x) / cellSize);
      const maximumX = Math.floor(Math.max(start.x, end.x) / cellSize);
      const minimumY = Math.floor(Math.min(start.y, end.y) / cellSize);
      const maximumY = Math.floor(Math.max(start.y, end.y) / cellSize);
      if ((maximumX - minimumX + 1) * (maximumY - minimumY + 1) > 100) continue;
      for (let x = minimumX; x <= maximumX; x += 1) {
        for (let y = minimumY; y <= maximumY; y += 1) add(x, y, segmentIndex);
      }
    }
  }
  return { grid, segments, cellSize };
}

function candidateSegments(point, spatialIndex) {
  const x = Math.floor(point.x / spatialIndex.cellSize);
  const y = Math.floor(point.y / spatialIndex.cellSize);
  const indices = new Set();
  for (let gridX = x - 1; gridX <= x + 1; gridX += 1) {
    for (let gridY = y - 1; gridY <= y + 1; gridY += 1) {
      for (const index of spatialIndex.grid.get(`${gridX},${gridY}`) || []) indices.add(index);
    }
  }
  return [...indices].map((index) => spatialIndex.segments[index]);
}

function routeHeading(route, index, projector) {
  const previous = route[Math.max(0, index - 1)];
  const next = route[Math.min(route.length - 1, index + 1)];
  const previousPoint = projector.forward(previous.latitude, previous.longitude);
  const nextPoint = projector.forward(next.latitude, next.longitude);
  return Math.atan2(nextPoint.y - previousPoint.y, nextPoint.x - previousPoint.x);
}

export function classifySurface(tags) {
  const surface = String(tags.surface || "").toLowerCase();
  const highway = String(tags.highway || "").toLowerCase();
  const tracktype = String(tags.tracktype || "").toLowerCase();
  if (["asphalt", "concrete", "paved", "paving_stones"].includes(surface)) return "tarmac";
  if (["gravel", "fine_gravel", "pebblestone", "compacted"].includes(surface)) return "gravel";
  if (["ground", "dirt", "earth", "clay", "woodchips"].includes(surface)) return "hard_trail";
  if (surface === "grass") return "wet_grass";
  if (["mud", "muddy"].includes(surface)) return "mud";
  if (surface === "sand") return "sand";
  if (tracktype === "grade1") return "gravel";
  if (["grade2", "grade3"].includes(tracktype)) return "hard_trail";
  if (tracktype === "grade4") return "wet_grass";
  if (tracktype === "grade5") return "mud";
  if (["residential", "service", "unclassified", "tertiary", "secondary", "primary"].includes(highway)) return "tarmac";
  return "hard_trail";
}

export function technicality(tags) {
  const highway = String(tags.highway || "").toLowerCase();
  const smoothness = String(tags.smoothness || "").toLowerCase();
  const tracktype = String(tags.tracktype || "").toLowerCase();
  const smoothnessScores = {
    excellent: 0, good: 0.2, intermediate: 0.5, bad: 1,
    very_bad: 1.3, horrible: 1.7, very_horrible: 2, impassable: 2
  };
  if (smoothnessScores[smoothness] !== undefined) return smoothnessScores[smoothness];
  const trackScores = { grade1: 0.2, grade2: 0.5, grade3: 1, grade4: 1.5, grade5: 2 };
  if (trackScores[tracktype] !== undefined) return trackScores[tracktype];
  if (["residential", "service", "cycleway"].includes(highway)) return 0;
  if (highway === "footway") return 0.4;
  if (["track", "path", "bridleway"].includes(highway)) return 0.9;
  return 0.3;
}

export function matchTerrainToChunks(chunks, route, ways, fallbackSurface = "hard_trail") {
  if (!ways.length) fail("terrain_inference_empty");
  const projector = projection(route);
  const spatialIndex = buildSpatialIndex(ways, projector);
  let previousWayId = null;
  const matched = chunks.map((chunk) => {
    const matches = [];
    for (const sample of chunk.samples) {
      const routeIndex = route.indexOf(sample);
      const projected = projector.forward(sample.latitude, sample.longitude);
      const heading = routeHeading(route, routeIndex, projector);
      let best = null;
      for (const segment of candidateSegments(projected, spatialIndex)) {
        const distanceM = pointToSegmentDistance(projected, segment);
        if (distanceM > 60) continue;
        const score = distanceM + headingDifference(heading, segment.heading) * 12 +
          (previousWayId && previousWayId !== segment.wayId ? 4 : 0);
        if (!best || score < best.score) best = { segment, distanceM, score };
      }
      if (best) {
        previousWayId = best.segment.wayId;
        matches.push({
          surface: classifySurface(best.segment.tags),
          technicality: technicality(best.segment.tags),
          confidence: clamp((1 - best.distanceM / 60) * (best.segment.tags.surface ? 1 : 0.72), 0, 1)
        });
      }
    }
    if (!matches.length) return { ...chunk, dominantSurface: null, technicality: null, osmConfidence: 0 };
    const counts = Object.fromEntries(SURFACES.map((surface) => [surface, 0]));
    for (const match of matches) counts[match.surface] += 1;
    const dominantSurface = SURFACES.reduce((best, surface) => counts[surface] > counts[best] ? surface : best, SURFACES[0]);
    const sampleCoverage = matches.length / chunk.samples.length;
    return {
      ...chunk,
      dominantSurface,
      technicality: matches.reduce((sum, match) => sum + match.technicality, 0) / matches.length,
      surfaceMix: Object.fromEntries(SURFACES.map((surface) => [surface, counts[surface] / matches.length])),
      osmConfidence: sampleCoverage * matches.reduce((sum, match) => sum + match.confidence, 0) / matches.length,
      osmSource: "matched"
    };
  });
  const matchedIndices = matched.map((chunk, index) => chunk.dominantSurface ? index : null).filter(Number.isInteger);
  return matched.map((chunk, index) => {
    if (chunk.dominantSurface) return chunk;
    if (!matchedIndices.length) {
      return {
        ...chunk,
        dominantSurface: fallbackSurface,
        technicality: fallbackSurface === "tarmac" ? 0 : 0.6,
        surfaceMix: surfaceMix(fallbackSurface),
        osmConfidence: 0,
        osmSource: "fallback"
      };
    }
    const nearest = matchedIndices.reduce((best, candidate) =>
      Math.abs(candidate - index) < Math.abs(best - index) ? candidate : best, matchedIndices[0]);
    const source = matched[nearest];
    return {
      ...chunk,
      dominantSurface: source.dominantSurface,
      technicality: source.technicality,
      surfaceMix: source.surfaceMix,
      osmConfidence: source.osmConfidence * 0.4,
      osmSource: "adjacent"
    };
  });
}
