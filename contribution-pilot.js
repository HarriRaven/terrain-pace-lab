(() => {
  const $ = (selector) => document.querySelector(selector);
  const state = { config: null, lastReceipt: null };
  const participantStorageKey = "tpl-pilot-participant-token-v1";

  function setStatus(message, kind = "") {
    const element = $("#contributionStatus");
    if (!element) return;
    element.textContent = message;
    element.className = `contribution-status ${kind}`.trim();
  }

  async function api(path, body) {
    const response = await fetch(`/.netlify/functions/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: "same-origin",
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || "The contribution service could not complete the request.");
    return payload;
  }

  function downloadReceipt(receipt) {
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `terrain-pace-lab-contribution-${receipt.contributionId}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function fileSha256(file) {
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  function closeDialog() {
    $("#contributionOverlay").hidden = true;
    document.body.classList.remove("modal-open");
    setStatus("");
  }

  function openDialog() {
    const file = $("#fitFile")?.files?.[0];
    if (!file) return;
    $("#contributionOverlay").hidden = false;
    document.body.classList.add("modal-open");
    $("#consentVersionLabel").textContent = state.config?.consentVersion
      ? `Consent version: ${state.config.consentVersion}.`
      : "";
    $("#contributionPrivacyLink").href = state.config?.privacyNoticeUrl || "/PRIVACY_NOTICE_FIT_CONTRIBUTIONS.html";
    $("#contributionTermsLink").href = state.config?.contributionTermsUrl || "/DATA_CONTRIBUTION_TERMS.html";
    $("#invitationToken").focus();
  }

  function requiredConfirmations() {
    return [
      "#confirmEligibility",
      "#confirmOwnership",
      "#confirmDataUnderstanding",
      "#confirmUses",
      "#confirmExplicitConsent",
    ].every((selector) => $(selector)?.checked === true);
  }

  async function submitContribution() {
    const file = $("#fitFile")?.files?.[0];
    if (!file || !state.config?.available) return setStatus("The contribution pilot is not currently available.", "error");
    if (!requiredConfirmations()) return setStatus("Actively tick every required confirmation before contributing.", "error");
    const invitationToken = $("#invitationToken").value.trim();
    if (!invitationToken) return setStatus("Enter the invitation code.", "error");
    const lowerName = file.name.toLowerCase();
    const fileKind = lowerName.endsWith(".fit.gz") ? "fit_gz" : lowerName.endsWith(".fit") ? "fit" : null;
    if (!fileKind) return setStatus("Only a FIT or FIT.GZ activity can be contributed.", "error");
    if (file.size > state.config.maxFitBytes) return setStatus("The selected FIT file exceeds the pilot file-size limit.", "error");

    const button = $("#submitContributionButton");
    button.disabled = true;
    let created = null;
    try {
      setStatus("Calculating a local file checksum…");
      const checksum = await fileSha256(file);
      const rememberedParticipant = localStorage.getItem(participantStorageKey);
      setStatus("Creating a private one-file upload…");
      created = await api("create-contribution", {
        invitationToken,
        participantToken: rememberedParticipant || null,
        fileSha256: checksum,
        fileSizeBytes: file.size,
        fileKind,
        appVersion: "v0.3.4.2-pilot-model-v5.1",
        engineVersion: "v5.1",
        consentVersion: state.config.consentVersion,
        consent: {
          isUkBased: true,
          isAtLeast18: true,
          ownsActivity: true,
          consentsSpecialCategoryProcessing: true,
          permitsResearchUse: true,
          permitsPotentialCommercialUse: true,
          acceptsRouteProcessing: true,
          acceptsRaw30DayRetention: true,
          acceptsDerived3YearRetention: true,
        },
      });
      const client = window.supabase.createClient(
        state.config.supabaseUrl,
        state.config.supabasePublishableKey,
        { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
      );
      setStatus("Uploading directly to private storage…");
      const { error: uploadError } = await client.storage
        .from(created.upload.bucket)
        .uploadToSignedUrl(created.upload.path, created.upload.token, file, {
          contentType: "application/octet-stream",
          upsert: false,
        });
      if (uploadError) throw new Error("The private FIT upload failed. No activity was accepted.");
      setStatus("Verifying the uploaded FIT and sealing the consent receipt…");
      const finalised = await api("finalise-contribution", {
        contributionId: created.contributionId,
        deletionToken: created.deletionToken,
      });
      const participantToken = created.participantToken || rememberedParticipant || null;
      if ($("#rememberParticipantToken").checked && participantToken) {
        localStorage.setItem(participantStorageKey, participantToken);
      }
      const receipt = {
        receiptVersion: "tpl-fit-contribution-receipt-v1",
        controller: "Harri Ravenscroft",
        controllerEmail: "harri.ravenscroft@hotmail.co.uk",
        contributionId: created.contributionId,
        participantId: created.participantId,
        participantToken,
        deletionToken: created.deletionToken,
        consentVersion: created.consentVersion,
        status: finalised.status,
        uploadedAt: finalised.uploadedAt,
        rawDeleteAfter: finalised.rawDeleteAfter,
        derivedDeleteAfter: finalised.derivedDeleteAfter,
        managementUrl: new URL(state.config.managementUrl, location.origin).href,
        instruction: "Keep this file private. To check status or withdraw and delete the contribution, open managementUrl and upload this receipt there.",
      };
      state.lastReceipt = receipt;
      downloadReceipt(receipt);
      setStatus("Contribution received. Your private deletion receipt has been downloaded. Use the button below at any time to check its status or withdraw and delete it.", "success");
      $("#invitationToken").value = "";
      button.textContent = "Download receipt again";
      button.onclick = () => downloadReceipt(state.lastReceipt);
      const managementPanel = $("#postUploadManagement");
      const managementLink = $("#postUploadManagementLink");
      if (managementPanel && managementLink) {
        managementLink.href = receipt.managementUrl;
        managementPanel.hidden = false;
      }
    } catch (error) {
      if (created?.contributionId && created?.deletionToken) {
        await api("withdraw-contribution", {
          contributionId: created.contributionId,
          deletionToken: created.deletionToken,
        }).catch(() => {});
      }
      setStatus(error.message || "The contribution could not be completed.", "error");
    } finally {
      button.disabled = false;
    }
  }

  async function initialise() {
    try {
      const response = await fetch("/.netlify/functions/pilot-config", { cache: "no-store", credentials: "same-origin" });
      const payload = await response.json();
      if (response.ok) state.config = payload;
    } catch {
      state.config = null;
    }
    window.addEventListener("tpl:analysis-complete", (event) => {
      const panel = $("#contributionPanel");
      if (panel) panel.hidden = !(state.config?.available && event.detail?.mode === "fit");
    });
    $("#openContributionButton")?.addEventListener("click", openDialog);
    $("#closeContributionButton")?.addEventListener("click", closeDialog);
    $("#cancelContributionButton")?.addEventListener("click", closeDialog);
    $("#submitContributionButton")?.addEventListener("click", submitContribution);
    $("#contributionOverlay")?.addEventListener("click", (event) => {
      if (event.target === $("#contributionOverlay")) closeDialog();
    });
  }

  initialise();
})();
