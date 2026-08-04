import { randomUUID } from "node:crypto";
import { processContribution, SHARED_PROCESSOR_VERSION } from "../core/processor.mjs";
import { sha256Hex } from "../core/util.mjs";

const RAW_BUCKET = "tpl-fit-raw";
const DERIVED_BUCKET = "tpl-derived-private";

export async function runOneProcessingJob({ jobStore, objectStore, terrainSource }) {
  const runnerJobId = randomUUID();
  const job = await jobStore.claimNext(runnerJobId);
  if (!job) return { ok: true, status: "idle", safe_code: "no_queued_job" };
  let artifactKey = null;
  const failJob = async (code, detail) => {
    await jobStore.markFailed(job, code, detail);
    return { ok: false, status: "failed", safe_code: code };
  };

  try {
    if (job.storage_bucket !== RAW_BUCKET) return failJob("raw_download_failed", "The private raw object could not be staged.");
    const fitBytes = await objectStore.download(job.storage_bucket, job.storage_object_key);
    const manifest = {
      contribution_id: job.contribution_id,
      athlete_id: job.athlete_id,
      shoe_type: job.shoe_type || "unknown",
      consent_version: job.consent_version,
      pipeline_version: job.pipeline_version || SHARED_PROCESSOR_VERSION,
      source_checksum: job.source_checksum,
      activity_sequence: job.activity_sequence ?? null
    };
    const result = await processContribution({ fitBytes, manifest, terrainSource });
    if (!result.ok) return failJob(result.failure_code, result.failure_detail_sanitised);
    if (!(await jobStore.isActive(job))) return { ok: false, status: "cancelled", safe_code: "withdrawal_won_race" };

    artifactKey = `contributions/${job.contribution_id}/${job.processing_run_id}/chunk_table.json.gz`;
    await objectStore.uploadNoOverwrite(DERIVED_BUCKET, artifactKey, result.artifact_bytes, "application/gzip");
    const verified = await objectStore.download(DERIVED_BUCKET, artifactKey);
    if (await sha256Hex(verified) !== result.output_sha256) {
      await objectStore.remove(DERIVED_BUCKET, artifactKey);
      return failJob("derived_upload_failed", "The derived artifact could not be verified in private storage.");
    }
    if (!(await jobStore.isActive(job))) {
      await objectStore.remove(DERIVED_BUCKET, artifactKey);
      return { ok: false, status: "cancelled", safe_code: "withdrawal_won_race" };
    }
    try {
      await jobStore.finalise(job, result, artifactKey, DERIVED_BUCKET);
    } catch {
      await objectStore.remove(DERIVED_BUCKET, artifactKey);
      if (!(await jobStore.isActive(job))) return { ok: false, status: "cancelled", safe_code: "withdrawal_won_race" };
      return failJob("database_state_conflict", "The processing state changed before completion.");
    }
    return { ok: true, status: "succeeded", safe_code: "processed", chunk_count: result.chunk_count };
  } catch {
    if (artifactKey) await objectStore.remove(DERIVED_BUCKET, artifactKey).catch(() => {});
    return failJob("processing_failed", "The activity could not be processed safely.");
  }
}
