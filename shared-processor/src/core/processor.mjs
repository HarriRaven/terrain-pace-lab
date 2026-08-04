import pako from "pako";
import { analyseFitBytes } from "./analyse.mjs";
import { SafeProcessingError, fail, safeFailure } from "./errors.mjs";
import { createPrivateRows, DERIVED_SCHEMA_VERSION, validateManifest } from "./privacy.mjs";
import { sha256Hex } from "./util.mjs";

export const SHARED_PROCESSOR_VERSION = "tpl_node_shared_v0.3.1";

function stableArtifact(rows, manifest, terrain) {
  return {
    schema_version: DERIVED_SCHEMA_VERSION,
    pipeline_version: manifest.pipeline_version,
    chunk_distance_semantics: "legacy_v5_record_span",
    exact_gps_removed: true,
    source_timestamps_removed: true,
    terrain_tile_index_schema_version: terrain.tileIndexSchemaVersion,
    rows
  };
}

export async function processContribution({
  fitBytes,
  manifest,
  terrainSource,
  existingSourceChecksums = new Set()
}) {
  try {
    validateManifest(manifest);
    const bytes = fitBytes instanceof Uint8Array ? fitBytes : new Uint8Array(fitBytes);
    const actualChecksum = await sha256Hex(bytes);
    if (actualChecksum !== manifest.source_checksum.toLowerCase()) fail("checksum_mismatch");
    if (existingSourceChecksums.has(actualChecksum)) fail("duplicate_source");

    const { chunks, terrain } = await analyseFitBytes({ fitBytes: bytes, terrainSource, chunkDistanceM: 100 });
    const rows = createPrivateRows(chunks, manifest);
    const artifact = stableArtifact(rows, manifest, terrain);
    const artifactBytes = pako.gzip(new TextEncoder().encode(JSON.stringify(artifact)), { level: 9, mtime: 0 });
    const outputSha256 = await sha256Hex(artifactBytes);
    return {
      ok: true,
      status: "succeeded",
      contribution_id: manifest.contribution_id,
      athlete_id: manifest.athlete_id,
      pipeline_version: manifest.pipeline_version,
      schema_version: DERIVED_SCHEMA_VERSION,
      chunk_count: rows.length,
      output_sha256: outputSha256,
      exact_gps_removed: true,
      source_timestamps_removed: true,
      selected_terrain_tiles: terrain.selectedTiles,
      artifact,
      artifact_bytes: artifactBytes
    };
  } catch (error) {
    if (error instanceof SafeProcessingError) return safeFailure(error, manifest?.pipeline_version || SHARED_PROCESSOR_VERSION);
    return safeFailure(new SafeProcessingError("processing_failed", error), manifest?.pipeline_version || SHARED_PROCESSOR_VERSION);
  }
}
