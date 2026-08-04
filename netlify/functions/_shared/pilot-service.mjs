import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { HttpError } from "./http.mjs";

const RAW_BUCKET = "tpl-fit-raw";
const DERIVED_BUCKET = "tpl-derived-private";
const APP_VERSION = "v0.3.4.1-pilot";
const MAX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw Object.assign(new Error(`missing_${name.toLowerCase()}`), { code: "server_not_configured" });
  return value;
}

export function getAdminClient() {
  return createClient(
    requiredEnv("SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { "X-Client-Info": `terrain-pace-lab/${APP_VERSION}` } },
    },
  );
}

export function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function token() {
  return randomBytes(32).toString("base64url");
}

function serviceFailure(code) {
  return Object.assign(new Error(code), { code });
}

function requireDbSuccess(result, code, requireData = false) {
  if (result?.error || (requireData && !result?.data)) {
    throw serviceFailure(code);
  }
  return result?.data;
}

function completionTimestamp(requestedAt, nowMs = Date.now()) {
  const requestedMs = Date.parse(requestedAt);
  if (!Number.isFinite(requestedMs)) throw serviceFailure("deletion_request_timestamp_invalid");
  return new Date(Math.max(nowMs, requestedMs + 1)).toISOString();
}

function assertHexSha256(value) {
  if (!/^[0-9a-f]{64}$/.test(String(value || ""))) {
    throw new HttpError(400, "invalid_checksum", "The file checksum is invalid.");
  }
}

function assertUuid(value) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""))) {
    throw new HttpError(400, "invalid_identifier", "The contribution identifier is invalid.");
  }
}

function assertAllConsent(consent) {
  const fields = [
    "isUkBased",
    "isAtLeast18",
    "ownsActivity",
    "consentsSpecialCategoryProcessing",
    "permitsResearchUse",
    "permitsPotentialCommercialUse",
    "acceptsRouteProcessing",
    "acceptsRaw30DayRetention",
    "acceptsDerived3YearRetention",
  ];
  if (!consent || fields.some((field) => consent[field] !== true)) {
    throw new HttpError(400, "consent_incomplete", "Every required confirmation must be actively accepted.");
  }
}

async function selectPilot(admin) {
  const { data: settings, error: settingsError } = await admin
    .from("tpl_pilot_settings")
    .select("collection_enabled,pilot_mode,minimum_age,allowed_country_code,raw_retention,derived_retention,max_fit_bytes")
    .eq("id", 1)
    .single();
  if (settingsError || !settings) throw Object.assign(new Error("settings_unavailable"), { code: "settings_unavailable" });

  const now = new Date().toISOString();
  const { data: versions, error: versionError } = await admin
    .from("tpl_consent_versions")
    .select("id,version_label,privacy_notice_sha256,contribution_terms_sha256,explicit_consent_sha256,live_from")
    .eq("approved_for_live", true)
    .is("retired_at", null)
    .lte("live_from", now)
    .order("live_from", { ascending: false })
    .limit(1);
  if (versionError) throw Object.assign(new Error("consent_version_unavailable"), { code: "consent_version_unavailable" });
  return { settings, consentVersion: versions?.[0] || null };
}

export async function getPilotConfig() {
  const admin = getAdminClient();
  const { settings, consentVersion } = await selectPilot(admin);
  const available = settings.collection_enabled === true && Boolean(consentVersion);
  return {
    available,
    pilotMode: settings.pilot_mode,
    minimumAge: settings.minimum_age,
    allowedCountryCode: settings.allowed_country_code,
    maxFitBytes: Number(settings.max_fit_bytes),
    consentVersion: available ? consentVersion.version_label : null,
    privacyNoticeUrl: "/PRIVACY_NOTICE_FIT_CONTRIBUTIONS.html",
    contributionTermsUrl: "/DATA_CONTRIBUTION_TERMS.html",
    managementUrl: "/manage-contribution.html",
    supabaseUrl: available ? requiredEnv("SUPABASE_URL") : null,
    supabasePublishableKey: available ? requiredEnv("SUPABASE_PUBLISHABLE_KEY") : null,
  };
}

async function requireAvailablePilot(admin) {
  const pilot = await selectPilot(admin);
  if (!pilot.settings.collection_enabled || !pilot.consentVersion) {
    throw new HttpError(503, "collection_closed", "FIT contributions are not currently being accepted.");
  }
  return pilot;
}

async function reserveInvitation(admin, invitationToken) {
  if (typeof invitationToken !== "string" || invitationToken.length < 24 || invitationToken.length > 256) {
    throw new HttpError(403, "invitation_invalid", "The invitation could not be verified.");
  }
  const now = new Date().toISOString();
  const { data: invitation, error } = await admin
    .from("tpl_invitations")
    .select("id,max_uses,uses_count")
    .eq("code_sha256", sha256(invitationToken))
    .is("revoked_at", null)
    .gt("expires_at", now)
    .maybeSingle();
  if (error || !invitation || invitation.uses_count >= invitation.max_uses) {
    throw new HttpError(403, "invitation_invalid", "The invitation could not be verified.");
  }
  const nextCount = invitation.uses_count + 1;
  const { data: reserved, error: reserveError } = await admin
    .from("tpl_invitations")
    .update({ uses_count: nextCount, last_used_at: now })
    .eq("id", invitation.id)
    .eq("uses_count", invitation.uses_count)
    .lt("uses_count", invitation.max_uses)
    .select("id")
    .maybeSingle();
  if (reserveError || !reserved) {
    throw new HttpError(409, "invitation_already_used", "The invitation is no longer available.");
  }
  return { id: invitation.id, previousCount: invitation.uses_count, reservedCount: nextCount };
}

async function releaseInvitation(admin, reservation) {
  if (!reservation) return;
  await admin
    .from("tpl_invitations")
    .update({ uses_count: reservation.previousCount })
    .eq("id", reservation.id)
    .eq("uses_count", reservation.reservedCount);
}

async function resolveParticipant(admin, participantToken) {
  if (participantToken) {
    if (typeof participantToken !== "string" || participantToken.length < 24 || participantToken.length > 256) {
      throw new HttpError(403, "participant_invalid", "The contributor credential could not be verified.");
    }
    const { data, error } = await admin
      .from("tpl_participants")
      .select("id,public_id")
      .eq("access_token_sha256", sha256(participantToken))
      .eq("status", "active")
      .maybeSingle();
    if (error || !data) throw new HttpError(403, "participant_invalid", "The contributor credential could not be verified.");
    return { participant: data, plaintextToken: null, created: false };
  }
  const plaintextToken = token();
  const { data, error } = await admin
    .from("tpl_participants")
    .insert({ access_token_sha256: sha256(plaintextToken) })
    .select("id,public_id")
    .single();
  if (error || !data) throw Object.assign(new Error("participant_create_failed"), { code: "participant_create_failed" });
  return { participant: data, plaintextToken, created: true };
}

async function audit(admin, contributionId, eventCode, result, detailCode = null) {
  const auditResult = await admin.from("tpl_audit_events").insert({
    contribution_id: contributionId,
    event_code: eventCode,
    actor_kind: "edge_function",
    result,
    detail_code: detailCode,
  });
  requireDbSuccess(auditResult, "audit_event_failed");
}

export async function createContribution(input) {
  const admin = getAdminClient();
  const { settings, consentVersion } = await requireAvailablePilot(admin);
  assertAllConsent(input.consent);
  assertHexSha256(input.fileSha256);
  const fileSize = Number(input.fileSizeBytes);
  if (!Number.isInteger(fileSize) || fileSize < 1 || fileSize > Number(settings.max_fit_bytes)) {
    throw new HttpError(400, "file_size_invalid", `The FIT file must be no larger than ${Math.floor(Number(settings.max_fit_bytes) / 1048576)} MB.`);
  }
  if (!['fit', 'fit_gz'].includes(input.fileKind)) {
    throw new HttpError(400, "file_type_invalid", "Only FIT or FIT.GZ activity files can be contributed.");
  }
  if (input.consentVersion !== consentVersion.version_label) {
    throw new HttpError(409, "consent_version_changed", "The consent wording has changed. Please review it again.");
  }
  if (String(input.appVersion || "").length < 1 || String(input.appVersion).length > 80) {
    throw new HttpError(400, "app_version_invalid", "The application version is invalid.");
  }

  const { data: duplicate } = await admin
    .from("tpl_contributions")
    .select("id")
    .eq("file_sha256", input.fileSha256)
    .limit(1)
    .maybeSingle();
  if (duplicate) throw new HttpError(409, "duplicate_file", "This activity has already been contributed.");

  let reservation = null;
  let participantResult = null;
  try {
    reservation = await reserveInvitation(admin, input.invitationToken);
    participantResult = await resolveParticipant(admin, input.participantToken || null);
    const contributionId = randomUUID();
    const deletionToken = token();
    const storageObjectKey = `${contributionId}/${randomUUID()}.${input.fileKind === 'fit_gz' ? 'fit.gz' : 'fit'}`;
    const now = new Date().toISOString();
    const { data: contribution, error: contributionError } = await admin
      .from("tpl_contributions")
      .insert({
        id: contributionId,
        participant_id: participantResult.participant.id,
        invitation_id: reservation.id,
        consent_version_id: consentVersion.id,
        storage_bucket: RAW_BUCKET,
        storage_object_key: storageObjectKey,
        file_sha256: input.fileSha256,
        file_size_bytes: fileSize,
        reported_mime_type: input.fileKind === "fit_gz" ? "application/gzip" : "application/octet-stream",
        deletion_token_sha256: sha256(deletionToken),
        app_version: input.appVersion,
        engine_version: input.engineVersion || null,
        status: "uploading",
        upload_started_at: now,
      })
      .select("id,created_at,derived_delete_after")
      .single();
    if (contributionError || !contribution) throw Object.assign(new Error("contribution_create_failed"), { code: "contribution_create_failed" });

    const { error: consentError } = await admin.from("tpl_consent_records").insert({
      contribution_id: contributionId,
      consent_version_id: consentVersion.id,
      is_uk_based: true,
      is_at_least_18: true,
      owns_activity: true,
      consents_special_category_processing: true,
      permits_research_use: true,
      permits_potential_commercial_use: true,
      accepts_route_processing: true,
      accepts_raw_30_day_retention: true,
      accepts_derived_3_year_retention: true,
      capture_method: "web_explicit_v0.3.4.1",
    });
    if (consentError) {
      await admin.from("tpl_contributions").delete().eq("id", contributionId);
      throw Object.assign(new Error("consent_record_failed"), { code: "consent_record_failed" });
    }

    const { data: signed, error: signError } = await admin.storage
      .from(RAW_BUCKET)
      .createSignedUploadUrl(storageObjectKey, { upsert: false });
    if (signError || !signed?.token) {
      await admin.from("tpl_contributions").update({ status: "rejected", rejection_code: "upload_capability_failed" }).eq("id", contributionId);
      await audit(admin, contributionId, "upload_capability_create", "failed", "storage_error");
      throw Object.assign(new Error("upload_capability_failed"), { code: "upload_capability_failed" });
    }
    await audit(admin, contributionId, "contribution_create", "succeeded");
    return {
      contributionId,
      deletionToken,
      participantToken: participantResult.plaintextToken,
      participantId: participantResult.participant.public_id,
      consentVersion: consentVersion.version_label,
      upload: { bucket: RAW_BUCKET, path: storageObjectKey, token: signed.token },
      provisionalReceipt: {
        controller: "Harri Ravenscroft",
        contributionId,
        participantId: participantResult.participant.public_id,
        consentVersion: consentVersion.version_label,
        createdAt: contribution.created_at,
        rawDeleteNoLaterThanDays: 30,
        derivedDeleteNoLaterThanYears: 3,
      },
    };
  } catch (error) {
    if (participantResult?.created && participantResult?.participant?.id) {
      const { count } = await admin.from("tpl_contributions").select("id", { count: "exact", head: true }).eq("participant_id", participantResult.participant.id);
      if (count === 0) await admin.from("tpl_participants").delete().eq("id", participantResult.participant.id);
    }
    await releaseInvitation(admin, reservation);
    throw error;
  }
}

function validFitPayload(buffer) {
  let payload = buffer;
  if (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b) {
    try {
      payload = gunzipSync(buffer, { maxOutputLength: MAX_UNCOMPRESSED_BYTES });
    } catch {
      return false;
    }
  }
  return payload.length >= 12 && payload.subarray(8, 12).toString("ascii") === ".FIT";
}

async function findContributionByCredential(admin, contributionId, deletionToken) {
  assertUuid(contributionId);
  if (typeof deletionToken !== "string" || deletionToken.length < 24 || deletionToken.length > 256) {
    throw new HttpError(404, "contribution_not_found", "The contribution or deletion credential could not be verified.");
  }
  const { data, error } = await admin
    .from("tpl_contributions")
    .select("id,participant_id,status,storage_bucket,storage_object_key,file_sha256,file_size_bytes,uploaded_at,raw_delete_after,raw_deleted_at,derived_delete_after,withdrawn_at,created_at,consent_version_id")
    .eq("id", contributionId)
    .eq("deletion_token_sha256", sha256(deletionToken))
    .maybeSingle();
  if (error || !data) throw new HttpError(404, "contribution_not_found", "The contribution or deletion credential could not be verified.");
  return data;
}

export async function finaliseContribution(input) {
  const admin = getAdminClient();
  const contribution = await findContributionByCredential(admin, input.contributionId, input.deletionToken);
  if (!['created', 'uploading'].includes(contribution.status)) {
    throw new HttpError(409, "cannot_finalise", "This contribution cannot be finalised again.");
  }
  const { data: blob, error: downloadError } = await admin.storage
    .from(contribution.storage_bucket)
    .download(contribution.storage_object_key);
  if (downloadError || !blob) throw new HttpError(409, "upload_missing", "The FIT upload was not found. Please try contributing again.");
  const bytes = Buffer.from(await blob.arrayBuffer());
  const settings = (await selectPilot(admin)).settings;
  const actualHash = sha256(bytes);
  const valid = bytes.length === Number(contribution.file_size_bytes)
    && bytes.length <= Number(settings.max_fit_bytes)
    && actualHash === contribution.file_sha256
    && validFitPayload(bytes);
  if (!valid) {
    await admin.storage.from(contribution.storage_bucket).remove([contribution.storage_object_key]);
    await admin.from("tpl_contributions").update({
      status: "rejected",
      rejection_code: "upload_validation_failed",
      raw_deleted_at: new Date().toISOString(),
      raw_delete_after: new Date().toISOString(),
    }).eq("id", contribution.id);
    await audit(admin, contribution.id, "upload_finalise", "failed", "validation_failed");
    throw new HttpError(400, "upload_validation_failed", "The uploaded file did not match the selected FIT activity.");
  }
  const uploadedAt = new Date();
  const rawDeleteAfter = new Date(uploadedAt.getTime() + 30 * 86400000);
  const derivedDeleteAfter = new Date(uploadedAt);
  derivedDeleteAfter.setUTCFullYear(derivedDeleteAfter.getUTCFullYear() + 3);
  const { data: updated, error: updateError } = await admin.from("tpl_contributions").update({
    status: "uploaded",
    uploaded_at: uploadedAt.toISOString(),
    raw_delete_after: rawDeleteAfter.toISOString(),
    derived_delete_after: derivedDeleteAfter.toISOString(),
  }).eq("id", contribution.id).in("status", ["created", "uploading"]).select("id").maybeSingle();
  if (updateError || !updated) throw new HttpError(409, "cannot_finalise", "This contribution cannot be finalised again.");
  await admin.from("tpl_processing_runs").insert({
    contribution_id: contribution.id,
    pipeline_version: "tpl_single_fit_ingestion_v0.1",
    status: "queued",
  });
  await audit(admin, contribution.id, "upload_finalise", "succeeded");
  return {
    contributionId: contribution.id,
    status: "uploaded",
    uploadedAt: uploadedAt.toISOString(),
    rawDeleteAfter: rawDeleteAfter.toISOString(),
    derivedDeleteAfter: derivedDeleteAfter.toISOString(),
  };
}

export async function contributionStatus(input) {
  const admin = getAdminClient();
  const contribution = await findContributionByCredential(admin, input.contributionId, input.deletionToken);
  const { data: consentVersion } = await admin
    .from("tpl_consent_versions")
    .select("version_label")
    .eq("id", contribution.consent_version_id)
    .single();
  return {
    contributionId: contribution.id,
    status: contribution.status,
    consentVersion: consentVersion?.version_label || null,
    createdAt: contribution.created_at,
    uploadedAt: contribution.uploaded_at,
    rawDeleteAfter: contribution.raw_delete_after,
    rawDeletedAt: contribution.raw_deleted_at,
    derivedDeleteAfter: contribution.derived_delete_after,
    withdrawnAt: contribution.withdrawn_at,
  };
}

export async function withdrawContribution(input) {
  const admin = getAdminClient();
  const contribution = await findContributionByCredential(admin, input.contributionId, input.deletionToken);
  if (['withdrawn', 'deleted'].includes(contribution.status)) {
    return { contributionId: contribution.id, status: contribution.status, alreadyCompleted: true };
  }
  const requestResult = await admin.from("tpl_deletion_requests").insert({
    contribution_id: contribution.id,
    request_channel: "deletion_token",
    status: "deleting",
  }).select("id,requested_at").single();
  const requestRow = requireDbSuccess(requestResult, "deletion_request_failed", true);
  const requestedAt = requestRow.requested_at;

  const pendingResult = await admin.from("tpl_contributions")
    .update({ status: "withdrawal_pending", withdrawn_at: requestedAt })
    .eq("id", contribution.id)
    .select("id")
    .maybeSingle();
  requireDbSuccess(pendingResult, "withdrawal_pending_update_failed", true);

  const processingCompletedAt = completionTimestamp(requestedAt);
  const cancelResult = await admin.from("tpl_processing_runs")
    .update({
      status: "cancelled",
      completed_at: processingCompletedAt,
      failure_code: "withdrawal_requested",
    })
    .eq("contribution_id", contribution.id)
    .in("status", ["queued", "running"])
    .select("id");
  requireDbSuccess(cancelResult, "processing_cancel_failed");

  let rawStatus = "not_present";
  if (contribution.storage_object_key && !contribution.raw_deleted_at) {
    const { error } = await admin.storage.from(contribution.storage_bucket).remove([contribution.storage_object_key]);
    rawStatus = error ? "failed" : "deleted";
  }
  const artifactsResult = await admin
    .from("tpl_derived_artifacts")
    .select("id,storage_object_key")
    .eq("contribution_id", contribution.id)
    .is("deleted_at", null);
  const artifacts = requireDbSuccess(artifactsResult, "derived_lookup_failed") || [];
  let derivedStatus = "not_present";
  if (artifacts.length) {
    const { error } = await admin.storage.from(DERIVED_BUCKET).remove(artifacts.map((row) => row.storage_object_key));
    if (error) {
      derivedStatus = "failed";
    } else {
      derivedStatus = "deleted";
      const derivedUpdateResult = await admin.from("tpl_derived_artifacts")
        .update({ deleted_at: completionTimestamp(requestedAt) })
        .eq("contribution_id", contribution.id)
        .is("deleted_at", null)
        .select("id");
      const updatedArtifacts = requireDbSuccess(derivedUpdateResult, "derived_record_update_failed") || [];
      if (updatedArtifacts.length !== artifacts.length) throw serviceFailure("derived_record_update_incomplete");
    }
  }
  const lineageResult = await admin
    .from("tpl_model_release_contributions")
    .select("model_release_id,inclusion_status")
    .eq("contribution_id", contribution.id)
    .eq("inclusion_status", "included");
  const lineageRows = requireDbSuccess(lineageResult, "lineage_lookup_failed") || [];
  const lineageStatus = lineageRows.length ? "retrain_required" : "not_in_model";
  if (lineageRows.length) {
    const lineageUpdateResult = await admin.from("tpl_model_release_contributions").update({
      inclusion_status: "withdrawal_review",
      reviewed_at: completionTimestamp(requestedAt),
    }).eq("contribution_id", contribution.id).eq("inclusion_status", "included").select("model_release_id");
    const updatedLineage = requireDbSuccess(lineageUpdateResult, "lineage_update_failed") || [];
    if (updatedLineage.length !== lineageRows.length) throw serviceFailure("lineage_update_incomplete");
  }
  const completed = rawStatus !== "failed" && derivedStatus !== "failed";
  const completedAt = completionTimestamp(requestedAt);
  const deletionUpdateResult = await admin.from("tpl_deletion_requests").update({
    status: completed ? "completed" : "failed",
    raw_status: rawStatus,
    derived_status: derivedStatus,
    lineage_status: lineageStatus,
    failure_code: completed ? null : "storage_deletion_failed",
    completed_at: completed ? completedAt : null,
  }).eq("id", requestRow.id).select("id").maybeSingle();
  requireDbSuccess(deletionUpdateResult, "deletion_request_update_failed", true);
  const contributionUpdate = {
    status: completed ? "withdrawn" : "withdrawal_pending",
    raw_deleted_at: rawStatus === "deleted" || rawStatus === "not_present" ? completedAt : null,
    storage_object_key: completed ? null : contribution.storage_object_key,
    file_sha256: completed ? null : contribution.file_sha256,
    file_size_bytes: completed ? null : contribution.file_size_bytes,
  };
  if (completed) {
    contributionUpdate.reported_mime_type = null;
    contributionUpdate.deletion_token_sha256 = sha256(token());
  }
  const contributionUpdateResult = await admin.from("tpl_contributions")
    .update(contributionUpdate)
    .eq("id", contribution.id)
    .select("id,status")
    .maybeSingle();
  requireDbSuccess(contributionUpdateResult, "withdrawal_completion_update_failed", true);
  await audit(admin, contribution.id, "withdrawal", completed ? "succeeded" : "failed", completed ? lineageStatus : "storage_deletion_failed");
  if (!completed) throw new HttpError(503, "withdrawal_pending", "The deletion request was recorded but could not yet be completed. Please contact the controller.");
  return {
    contributionId: contribution.id,
    status: "withdrawn",
    completedAt,
    rawStatus,
    derivedStatus,
    lineageStatus,
  };
}

export const __test = {
  validFitPayload,
  assertAllConsent,
  assertHexSha256,
  assertUuid,
  requireDbSuccess,
  completionTimestamp,
};
