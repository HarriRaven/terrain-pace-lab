import { getAdminClient } from "./_shared/pilot-service.mjs";

export const config = { schedule: "17 2 * * *" };

export default async () => {
  const admin = getAdminClient();
  const now = new Date().toISOString();
  const staleBefore = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: staleRows } = await admin
    .from("tpl_contributions")
    .select("id,storage_bucket,storage_object_key")
    .eq("status", "uploading")
    .lte("upload_started_at", staleBefore)
    .limit(100);
  for (const row of staleRows || []) {
    if (row.storage_object_key) {
      await admin.storage.from(row.storage_bucket).remove([row.storage_object_key]);
    }
    await admin.from("tpl_contributions").update({
      status: "expired",
      rejection_code: "upload_window_expired",
      raw_deleted_at: now,
      raw_delete_after: now,
      storage_object_key: null,
      file_sha256: null,
      file_size_bytes: null,
      reported_mime_type: null,
    }).eq("id", row.id).eq("status", "uploading");
    await admin.from("tpl_audit_events").insert({
      contribution_id: row.id,
      event_code: "stale_upload_expire",
      actor_kind: "retention_job",
      result: "succeeded",
    });
  }
  const { data: rawRows } = await admin
    .from("tpl_contributions")
    .select("id,storage_bucket,storage_object_key")
    .lte("raw_delete_after", now)
    .is("raw_deleted_at", null)
    .not("storage_object_key", "is", null)
    .limit(100);
  for (const row of rawRows || []) {
    const { error } = await admin.storage.from(row.storage_bucket).remove([row.storage_object_key]);
    if (!error) {
      await admin.from("tpl_contributions").update({ raw_deleted_at: now, storage_object_key: null }).eq("id", row.id);
      await admin.from("tpl_audit_events").insert({
        contribution_id: row.id,
        event_code: "raw_retention_delete",
        actor_kind: "retention_job",
        result: "succeeded",
      });
    }
  }
  const { data: derivedRows } = await admin
    .from("tpl_derived_artifacts")
    .select("id,contribution_id,storage_object_key")
    .lte("delete_after", now)
    .is("deleted_at", null)
    .limit(100);
  for (const row of derivedRows || []) {
    const { error } = await admin.storage.from("tpl-derived-private").remove([row.storage_object_key]);
    if (!error) {
      await admin.from("tpl_derived_artifacts").update({ deleted_at: now }).eq("id", row.id);
      await admin.from("tpl_audit_events").insert({
        contribution_id: row.contribution_id,
        event_code: "derived_retention_delete",
        actor_kind: "retention_job",
        result: "succeeded",
      });
    }
  }
  return new Response(null, { status: 204 });
};
