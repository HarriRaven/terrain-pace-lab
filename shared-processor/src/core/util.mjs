export const SURFACES = Object.freeze([
  "tarmac",
  "gravel",
  "hard_trail",
  "wet_grass",
  "mud",
  "sand"
]);

export function finiteNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function firstValue(record, names) {
  for (const name of names) {
    if (record?.[name] !== undefined && record?.[name] !== null) return record[name];
  }
  return null;
}

export function median(values) {
  const finite = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!finite.length) return null;
  const middle = Math.floor(finite.length / 2);
  return finite.length % 2
    ? finite[middle]
    : (finite[middle - 1] + finite[middle]) / 2;
}

export function mean(values) {
  const finite = values.filter(Number.isFinite);
  return finite.length ? finite.reduce((sum, value) => sum + value, 0) / finite.length : null;
}

export function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

export function toDate(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value;
  if (typeof value === "number" && Number.isFinite(value)) {
    const milliseconds = value < 1e11 ? (value + 631065600) * 1000 : value;
    const result = new Date(milliseconds);
    return Number.isFinite(result.getTime()) ? result : null;
  }
  const result = new Date(value);
  return Number.isFinite(result.getTime()) ? result : null;
}

export function semicircleCoordinate(value) {
  const number = finiteNumber(value);
  return number === null ? null : Math.abs(number) > 180 ? number * (180 / 2 ** 31) : number;
}

export function haversineMetres(longitude1, latitude1, longitude2, latitude2) {
  const radians = Math.PI / 180;
  const latitude1Rad = latitude1 * radians;
  const latitude2Rad = latitude2 * radians;
  const latitudeDelta = (latitude2 - latitude1) * radians;
  const longitudeDelta = (longitude2 - longitude1) * radians;
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(latitude1Rad) * Math.cos(latitude2Rad) * Math.sin(longitudeDelta / 2) ** 2;
  return 2 * 6371000 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function sha256Hex(bytes) {
  const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength)
  );
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

export function surfaceMix(dominant = null) {
  return Object.fromEntries(SURFACES.map((surface) => [surface, surface === dominant ? 1 : 0]));
}
