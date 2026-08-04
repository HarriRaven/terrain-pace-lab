export const SAFE_FAILURE_DETAILS = Object.freeze({
  invalid_input: "The processing manifest is invalid.",
  invalid_fit: "The uploaded activity could not be parsed as a supported FIT file.",
  no_record_tables: "The FIT file contains no usable activity records.",
  checksum_mismatch: "The staged file does not match its verified upload checksum.",
  duplicate_source: "This source checksum has already been processed.",
  output_exists: "A derived artifact already exists for this contribution.",
  track_too_short: "The activity contains too little usable track data.",
  terrain_unavailable: "Versioned static terrain data are unavailable for this route.",
  terrain_tile_load_failed: "Static terrain tiles could not be decoded for this route.",
  terrain_inference_empty: "Static terrain matching returned no usable route summary.",
  no_valid_chunks: "The activity produced no eligible 100 m chunks.",
  privacy_check_failed: "The derived artifact failed the privacy schema check.",
  controller_configuration_missing: "The private worker is not configured.",
  raw_download_failed: "The private raw object could not be staged.",
  derived_upload_failed: "The derived artifact could not be verified in private storage.",
  withdrawal_won_race: "Processing stopped because withdrawal took precedence.",
  database_state_conflict: "The processing state changed before completion.",
  processing_failed: "The activity could not be processed safely."
});

export class SafeProcessingError extends Error {
  constructor(code, internalCause = null) {
    const safeCode = Object.hasOwn(SAFE_FAILURE_DETAILS, code)
      ? code
      : "processing_failed";
    super(SAFE_FAILURE_DETAILS[safeCode], internalCause ? { cause: internalCause } : undefined);
    this.name = "SafeProcessingError";
    this.code = safeCode;
  }
}

export function safeFailure(error, pipelineVersion) {
  const code = error instanceof SafeProcessingError ? error.code : "processing_failed";
  return {
    ok: false,
    status: "failed",
    pipeline_version: pipelineVersion,
    failure_code: code,
    failure_detail_sanitised: SAFE_FAILURE_DETAILS[code]
  };
}

export function fail(code, cause = null) {
  throw new SafeProcessingError(code, cause);
}
