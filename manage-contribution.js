(() => {
  const $ = (selector) => document.querySelector(selector);

  function setStatus(message, kind = "") {
    const element = $("#managementStatus");
    element.textContent = message;
    element.className = `contribution-status ${kind}`.trim();
  }

  async function api(path) {
    const body = {
      contributionId: $("#manageContributionId").value.trim(),
      deletionToken: $("#manageDeletionToken").value.trim(),
    };
    const response = await fetch(`/.netlify/functions/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: "same-origin",
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || "The request could not be completed.");
    return payload;
  }

  function showResult(payload) {
    const result = $("#managementResult");
    const safe = { ...payload };
    delete safe.ok;
    result.textContent = JSON.stringify(safe, null, 2);
    result.hidden = false;
  }

  $("#receiptFile").addEventListener("change", async (event) => {
    try {
      const receipt = JSON.parse(await event.target.files[0].text());
      $("#manageContributionId").value = receipt.contributionId || "";
      $("#manageDeletionToken").value = receipt.deletionToken || "";
      setStatus("Receipt loaded locally. Choose status or withdrawal.");
    } catch {
      setStatus("That file is not a valid Terrain Pace Lab receipt.", "error");
    }
  });

  $("#checkContributionButton").addEventListener("click", async () => {
    try {
      setStatus("Checking contribution status…");
      const payload = await api("contribution-status");
      showResult(payload);
      setStatus("Status retrieved.", "success");
    } catch (error) {
      setStatus(error.message, "error");
    }
  });

  $("#withdrawContributionButton").addEventListener("click", async () => {
    if (!$("#confirmWithdrawal").checked) {
      return setStatus("Tick the withdrawal confirmation first.", "error");
    }
    if (!window.confirm("Withdraw this contribution and delete its raw and derived activity data?")) return;
    try {
      setStatus("Deleting the contribution…");
      const payload = await api("withdraw-contribution");
      showResult(payload);
      setStatus("Withdrawal and deletion completed. Keep the result with your original receipt.", "success");
    } catch (error) {
      setStatus(error.message, "error");
    }
  });
})();
