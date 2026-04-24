// MindLock Content Script
// Scans page content for blocked keywords and intercepts navigation

(async function () {
  // Don't run on our own blocked page
  if (window.location.href.includes('blocked.html')) return;

  const BLOCKED_PAGE = chrome.runtime.getURL('pages/blocked.html');

  // Get current status and keywords from background
  let blockedKeywords = [];
  let isLocked = false;

  try {
    const status = await chrome.runtime.sendMessage({ action: 'getStatus' });
    isLocked = status.isLocked || false;
    blockedKeywords = status.blockedKeywords || [];
  } catch (e) {
    return; // Extension context invalidated, bail
  }

  if (!isLocked || blockedKeywords.length === 0) return;

  // Check page title and URL for keywords
  function checkTextForKeywords(text) {
    if (!text) return false;
    const lower = text.toLowerCase();
    return blockedKeywords.some(kw => lower.includes(kw.toLowerCase()));
  }

  function redirectToBlocked() {
    window.location.replace(BLOCKED_PAGE);
  }

  // Check title immediately
  if (checkTextForKeywords(document.title)) {
    redirectToBlocked();
    return;
  }

  // Check URL path/params
  if (checkTextForKeywords(window.location.href)) {
    redirectToBlocked();
    return;
  }

  // Watch for title changes (SPAs)
  const titleObserver = new MutationObserver(() => {
    if (checkTextForKeywords(document.title)) {
      titleObserver.disconnect();
      redirectToBlocked();
    }
  });

  const titleEl = document.querySelector('title');
  if (titleEl) {
    titleObserver.observe(titleEl, { childList: true, subtree: true });
  }

  // Watch for page content changes (SPAs routing)
  let scanTimeout;
  const bodyObserver = new MutationObserver(() => {
    clearTimeout(scanTimeout);
    scanTimeout = setTimeout(() => {
      // Re-check title and URL after DOM updates
      if (checkTextForKeywords(document.title) || checkTextForKeywords(window.location.href)) {
        bodyObserver.disconnect();
        redirectToBlocked();
      }
    }, 300);
  });

  // Start observing once body exists
  if (document.body) {
    bodyObserver.observe(document.body, { childList: true, subtree: false });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      if (document.body) {
        bodyObserver.observe(document.body, { childList: true, subtree: false });
      }
    });
  }

  // Intercept pushState/replaceState for SPA navigation
  const originalPushState = history.pushState.bind(history);
  const originalReplaceState = history.replaceState.bind(history);

  history.pushState = function (...args) {
    originalPushState(...args);
    if (checkTextForKeywords(window.location.href)) redirectToBlocked();
  };

  history.replaceState = function (...args) {
    originalReplaceState(...args);
    if (checkTextForKeywords(window.location.href)) redirectToBlocked();
  };

  window.addEventListener('popstate', () => {
    if (checkTextForKeywords(window.location.href)) redirectToBlocked();
  });
})();
