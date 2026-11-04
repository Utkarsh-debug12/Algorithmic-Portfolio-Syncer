(() => {
  try {
    const script = document.createElement("script");
    script.src = chrome.runtime.getURL("injected/leetcode-interceptor.js");
    script.onload = function () {
      this.remove();
    };
    (document.head || document.documentElement).appendChild(script);
  } catch (err) {
    console.error("[APS] Failed to inject LeetCode interceptor:", err);
  }
})();
