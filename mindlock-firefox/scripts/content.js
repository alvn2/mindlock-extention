// MindLock Content Script v1.1
// Scans page content for blocked keywords and intercepts SPA navigation

(async function () {
  const BLOCKED_PAGE = chrome.runtime.getURL('pages/blocked.html');

  // Guard — don't run on our own blocked page (startsWith is precise)
  if (window.location.href.startsWith(BLOCKED_PAGE)) return;

  let blockedKeywords = [];
  let isLocked = false;
  let ytAllowlist = [];
  let scheduleMode = 'always';
  let scheduleStart = 9;
  let scheduleEnd = 18;

  try {
    const status = await chrome.runtime.sendMessage({ action: 'getStatus' });
    isLocked = status.isLocked || false;
    blockedKeywords = status.blockedKeywords || [];
    ytAllowlist = status.ytAllowlist || [];
    scheduleMode = status.scheduleMode || 'always';
    scheduleStart = status.scheduleStart !== undefined ? status.scheduleStart : 9;
    scheduleEnd = status.scheduleEnd !== undefined ? status.scheduleEnd : 18;
  } catch (e) {
    return;
  }

  if (!isLocked) return;

  // Schedule check
  function isWithinSchedule() {
    if (scheduleMode !== 'hours') return true;
    const hour = new Date().getHours();
    if (scheduleStart <= scheduleEnd) return hour >= scheduleStart && hour < scheduleEnd;
    return hour >= scheduleStart || hour < scheduleEnd;
  }

  if (!isWithinSchedule()) return;

  // YouTube allowlist check
  function isYouTubeAllowed(url) {
    try {
      const urlObj = new URL(url);
      if (!urlObj.hostname.replace('www.', '').includes('youtube.com')) return false;
      if (!ytAllowlist || ytAllowlist.length === 0) return false;
      const fullPath = urlObj.pathname + urlObj.search;
      return ytAllowlist.some(entry => {
        const clean = entry.trim().replace(/^https?:\/\/(www\.)?youtube\.com/, '');
        return clean && fullPath.startsWith(clean);
      });
    } catch {
      return false;
    }
  }

  function checkTextForKeywords(text) {
    if (!text) return false;
    const lower = text.toLowerCase();
    return blockedKeywords.some(kw => lower.includes(kw.toLowerCase()));
  }

  function redirectToBlocked() {
    window.location.replace(BLOCKED_PAGE);
  }

  function shouldBlock(url) {
    if (isYouTubeAllowed(url)) return false;
    return checkTextForKeywords(document.title) || checkTextForKeywords(url);
  }

  // Check immediately
  if (shouldBlock(window.location.href)) {
    redirectToBlocked();
    return;
  }

  // Watch title changes (SPAs)
  const titleObserver = new MutationObserver(() => {
    if (shouldBlock(window.location.href)) {
      titleObserver.disconnect();
      redirectToBlocked();
    }
  });
  const titleEl = document.querySelector('title');
  if (titleEl) titleObserver.observe(titleEl, { childList: true, subtree: true });

  // Watch body changes (SPA routing)
  let scanTimeout;
  const bodyObserver = new MutationObserver(() => {
    clearTimeout(scanTimeout);
    scanTimeout = setTimeout(() => {
      if (shouldBlock(window.location.href)) {
        bodyObserver.disconnect();
        redirectToBlocked();
      }
    }, 300);
  });

  if (document.body) {
    bodyObserver.observe(document.body, { childList: true, subtree: false });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      if (document.body) bodyObserver.observe(document.body, { childList: true, subtree: false });
    });
  }

  // Intercept SPA history navigation
  const originalPushState = history.pushState.bind(history);
  const originalReplaceState = history.replaceState.bind(history);

  history.pushState = function (...args) {
    originalPushState(...args);
    if (shouldBlock(window.location.href)) redirectToBlocked();
  };

  history.replaceState = function (...args) {
    originalReplaceState(...args);
    if (shouldBlock(window.location.href)) redirectToBlocked();
  };

  window.addEventListener('popstate', () => {
    if (shouldBlock(window.location.href)) redirectToBlocked();
  });
})();
