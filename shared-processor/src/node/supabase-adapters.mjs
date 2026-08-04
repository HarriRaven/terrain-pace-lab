import { createClient } from "@supabase/supabase-js";

export const DERIVED_ARTIFACT_KIND = "chunk_table";

function createServerClient(url, secretKey) {
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

function rpcRow(data) {
  if (Array.isArray(data)) return data[0] || null;
  return data || null;
}

export class SupabaseObjectStore {
  constructor(urlOrClient, secretKey = null) {
    this.client = typeof urlOrClient === "string"
      ? createServerClient(urlOrClient, secretKey)
      : urlOrClient;
  }

  async download(bucket, objectKey) {
    const { data, error } = await this.client.storage.from(bucket).download(objectKey, {}, { cache: "no-store" });
    if (error || !data) throw new Error("storage_download_failed");
    return new Uint8Array(await data.arrayBuffer());
  }

  async uploadNoOverwrite(bucket, objectKey, bytes, contentType) {
    const { error } = await this.client.storage.from(bucket).upload(objectKey, bytes, {
      contentType,
      cacheControl: "0",
      upsert: false
    });
    if (error) throw new Error("storage_upload_failed");
  }

  async remove(bucket, objectKey) {
    const { error } = await this.client.storage.from(bucket).remove([objectKey]);
    if (error) throw new Error("storage_delete_failed");
  }
}

export class SupabaseRpcJobStore {
  constructor(urlOrClient, secretKey = null) {
    this.client = typeof urlOrClient === "string"
      ? createServerClient(urlOrClient, secretKey)
      : urlOrClient;
  }

  async close() {}

  async claimNext(runnerJobId) {
    const { data, error } = await this.client.rpc("tpl_claim_processing_job", {
      p_runner_job_id: runnerJobId
    });
    if (error) throw new Error("database_state_conflict");
    const job = rpcRow(data);
    return job ? { ...job, runner_job_id: runnerJobId } : null;
  }

  async isActive(job) {
    const { data, error } = await this.client.rpc("tpl_processing_job_is_active", {
      p_processing_run_id: job.processing_run_id,
      p_contribution_id: job.contribution_id,
      p_runner_job_id: job.runner_job_id
    });
    if (error) throw new Error("database_state_conflict");
    return data === true;
  }

  async markFailed(job, failureCode, detail) {
    const safeCode = /^[a-z0-9_]{1,80}$/.test(failureCode) ? failureCode : "processing_failed";
    const safeDetail = String(detail).slice(0, 500);
    const { error } = await this.client.rpc("tpl_mark_processing_job_failed", {
      p_processing_run_id: job.processing_run_id,
      p_contribution_id: job.contribution_id,
      p_runner_job_id: job.runner_job_id,
      p_failure_code: safeCode,
      p_failure_detail: safeDetail
    });
    if (error) throw new Error("database_state_conflict");
  }

  async finalise(job, result, artifactKey, derivedBucket) {
    const { data, error } = await this.client.rpc("tpl_finalise_processing_job", {
      p_processing_run_id: job.processing_run_id,
      p_contribution_id: job.contribution_id,
      p_participant_id: job.participant_id,
      p_runner_job_id: job.runner_job_id,
      p_storage_bucket: derivedBucket,
      p_storage_object_key: artifactKey,
      p_artifact_sha256: result.output_sha256,
      p_schema_version: result.schema_version,
      p_record_count: result.chunk_count,
      p_artifact_kind: DERIVED_ARTIFACT_KIND
    });
    if (error || data !== true) throw new Error("database_state_conflict");
  }
}

export function adaptersFromEnvironment(environment = process.env) {
  const url = environment.TPL_SUPABASE_URL || environment.SUPABASE_URL;
  const secretKey = environment.TPL_SUPABASE_SECRET_KEY || environment.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !secretKey) throw new Error("controller_configuration_missing");
  const client = createServerClient(url, secretKey);
  return {
    objectStore: new SupabaseObjectStore(client),
    jobStore: new SupabaseRpcJobStore(client)
  };
}
