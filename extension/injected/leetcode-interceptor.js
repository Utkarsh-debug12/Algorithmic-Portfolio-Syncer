(() => {
  if (window.__APS_LEETCODE_INTERCEPTOR_INJECTED__) return;
  window.__APS_LEETCODE_INTERCEPTOR_INJECTED__ = true;

  const pendingSubmissions = new Map();

  // Helper to extract slug from URL
  function extractSlug(url) {
    const match = url.match(/\/problems\/([^/]+)\/(?:submit|interpret_solution)/);
    return match ? match[1] : null;
  }

  function handleCheckResponse(data, submissionId) {
    if (!data) return;
    const subId = String(submissionId || data.submission_id || "");
    const pending = pendingSubmissions.get(subId);

    // Success gate: ONLY state === 'SUCCESS' && status_msg === 'Accepted'
    if (data.state === "SUCCESS" && data.status_msg === "Accepted") {
      const payload = {
        platform: "leetcode",
        submissionId: subId,
        questionId: pending?.questionId || data.question_id,
        slug:
          pending?.slug || data.question_slug || extractSlug(window.location.pathname) || "unknown",
        title: data.question_title || pending?.slug || "LeetCode Problem",
        difficulty: data.question_difficulty || null,
        lang: pending?.lang || data.lang,
        code: pending?.typedCode || data.code,
        checkResult: data,
        submittedAt: new Date().toISOString(),
      };

      window.postMessage(
        {
          type: "APS_SUBMISSION_ACCEPTED",
          payload,
        },
        "*"
      );

      pendingSubmissions.delete(subId);
    } else if (data.state === "SUCCESS" && data.status_msg !== "Accepted") {
      // Finished with non-accepted verdict (Wrong Answer, Time Limit, etc.)
      pendingSubmissions.delete(subId);
    }
  }

  // 1. Intercept window.fetch
  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const [resource, config] = args;
    const url = typeof resource === "string" ? resource : resource?.url || "";

    const response = await originalFetch.apply(this, args);

    try {
      // Check for submit endpoint
      if (url.includes("/submit/") && config?.method === "POST" && config?.body) {
        let body;
        try {
          body = typeof config.body === "string" ? JSON.parse(config.body) : config.body;
        } catch {
          body = null;
        }

        if (body) {
          const clone = response.clone();
          clone
            .json()
            .then((resData) => {
              if (resData && resData.submission_id) {
                const subId = String(resData.submission_id);
                pendingSubmissions.set(subId, {
                  submissionId: subId,
                  slug: extractSlug(url) || extractSlug(window.location.pathname),
                  questionId: body.question_id,
                  lang: body.lang,
                  typedCode: body.typed_code,
                  timestamp: Date.now(),
                });
              }
            })
            .catch(() => {});
        }
      }

      // Check for check/ polling endpoint
      if (url.includes("/check/")) {
        const match =
          url.match(/\/check\/?(?:\?.*)?$/) || url.match(/\/submissions\/detail\/([^/]+)\/check/);
        const subIdFromUrl = match && match[1] ? match[1] : null;

        const clone = response.clone();
        clone
          .json()
          .then((resData) => {
            handleCheckResponse(resData, subIdFromUrl);
          })
          .catch(() => {});
      }
    } catch {
      // Never break page functionality
    }

    return response;
  };

  // 2. Intercept window.XMLHttpRequest
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this._apsMethod = method;
    this._apsUrl = String(url);
    return originalOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (body) {
    if (this._apsUrl && this._apsUrl.includes("/submit/") && this._apsMethod === "POST") {
      try {
        this._apsBody = typeof body === "string" ? JSON.parse(body) : body;
      } catch {
        this._apsBody = null;
      }
    }

    this.addEventListener("load", function () {
      try {
        if (!this.responseText) return;
        const url = this._apsUrl || "";

        if (url.includes("/submit/") && this._apsBody) {
          const resData = JSON.parse(this.responseText);
          if (resData && resData.submission_id) {
            const subId = String(resData.submission_id);
            pendingSubmissions.set(subId, {
              submissionId: subId,
              slug: extractSlug(url) || extractSlug(window.location.pathname),
              questionId: this._apsBody.question_id,
              lang: this._apsBody.lang,
              typedCode: this._apsBody.typed_code,
              timestamp: Date.now(),
            });
          }
        }

        if (url.includes("/check/")) {
          const match = url.match(/\/submissions\/detail\/([^/]+)\/check/);
          const subId = match ? match[1] : null;
          const resData = JSON.parse(this.responseText);
          handleCheckResponse(resData, subId);
        }
      } catch {
        // Fail-open
      }
    });

    return originalSend.call(this, body);
  };
})();
