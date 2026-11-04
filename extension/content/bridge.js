(() => {
  if (window.__APS_BRIDGE_LOADED__) return;
  window.__APS_BRIDGE_LOADED__ = true;

  window.addEventListener("message", (event) => {
    // Only accept messages from the same window
    if (event.source !== window) return;

    if (event.data && event.data.type === "APS_SUBMISSION_ACCEPTED") {
      try {
        chrome.runtime.sendMessage({
          type: "APS_SUBMISSION_ACCEPTED",
          payload: event.data.payload,
        });
      } catch (err) {
        console.warn("[APS] Could not relay submission to background service worker:", err);
      }
    }
  });
})();
