(() => {
  if (window.__APS_CODEFORCES_LOADED__) return;
  window.__APS_CODEFORCES_LOADED__ = true;

  const processedSubmissions = new Set();

  function parseProblemInfo(problemLink) {
    if (!problemLink) return null;
    const href = problemLink.getAttribute("href") || "";
    // e.g. /contest/1352/problem/C or /problemset/problem/1352/C
    const match = href.match(/(?:contest|problemset\/problem)\/(\d+)\/([A-Z0-9]+)/i);
    if (!match) return null;

    const contestId = match[1];
    const index = match[2].toUpperCase();
    const fullText = (problemLink.textContent || "").trim();
    // format often like: "1352C - K-th Not Divisible by n" or "C - K-th Not Divisible by n"
    const titleParts = fullText.split("-");
    const title = titleParts.length > 1 ? titleParts.slice(1).join("-").trim() : fullText;
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    return {
      contestId,
      problemIndex: index,
      title,
      slug,
      url: window.location.origin + href,
    };
  }

  async function fetchSubmissionSource(contestId, submissionId) {
    try {
      const url = `${window.location.origin}/contest/${contestId}/submission/${submissionId}`;
      const res = await fetch(url, { credentials: "same-origin" });
      if (!res.ok) return null;
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const pre = doc.querySelector("#program-source-text");
      return pre ? pre.textContent : null;
    } catch (err) {
      console.warn("[APS] Error fetching Codeforces submission source:", err);
      return null;
    }
  }

  async function checkRow(row) {
    try {
      const subId = row.getAttribute("data-submission-id");
      if (!subId || processedSubmissions.has(subId)) return;

      const verdictEl = row.querySelector(".verdict-accepted, span[class*='verdict-accepted']");
      const verdictText = (
        verdictEl ||
        row.querySelector("td.status-verdict, td:nth-child(6)")?.textContent ||
        ""
      ).trim();

      const isAccepted = verdictEl !== null || verdictText.toLowerCase().includes("accepted");
      if (!isAccepted) return;

      const problemLink = row.querySelector("td[data-problemid] a, td:nth-child(4) a");
      const problemInfo = parseProblemInfo(problemLink);
      if (!problemInfo) return;

      // Extract language
      const langEl = row.querySelector("td:nth-child(5)");
      const langText = (langEl?.textContent || "").trim();

      // Extract time & memory
      const timeText = (
        row.querySelector("td.time-consumed, td:nth-child(7)")?.textContent || ""
      ).trim();
      const memoryText = (
        row.querySelector("td.memory-consumed, td:nth-child(8)")?.textContent || ""
      ).trim();

      const timeMillis = parseInt(timeText.replace(/[^\d]/g, ""), 10) || null;
      const memoryKb = parseInt(memoryText.replace(/[^\d]/g, ""), 10) || null;
      const memoryBytes = memoryKb ? memoryKb * 1024 : null;

      processedSubmissions.add(subId);

      // Fetch source code
      const code = await fetchSubmissionSource(problemInfo.contestId, subId);
      if (!code) return;

      const payload = {
        platform: "codeforces",
        submissionId: subId,
        contestId: problemInfo.contestId,
        problemIndex: problemInfo.problemIndex,
        slug: problemInfo.slug,
        title: problemInfo.title,
        lang: langText,
        code,
        timeConsumedMillis: timeMillis,
        memoryConsumedBytes: memoryBytes,
        submittedAt: new Date().toISOString(),
      };

      chrome.runtime.sendMessage({
        type: "APS_SUBMISSION_ACCEPTED",
        payload,
      });
    } catch {
      // Fail-open
    }
  }

  function scanTable() {
    const rows = document.querySelectorAll("tr[data-submission-id]");
    for (const row of rows) {
      checkRow(row);
    }
  }

  // Initial scan and MutationObserver for dynamically updated verdicts
  scanTable();

  const observer = new MutationObserver(() => {
    scanTable();
  });

  const table = document.querySelector("table.status-frame-datatable");
  if (table) {
    observer.observe(table, { childList: true, subtree: true });
  }
})();
