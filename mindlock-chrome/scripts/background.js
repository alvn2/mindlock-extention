// MindLock Background Service Worker
// Handles blocking, timer management, and lock enforcement

const BLOCKED_PAGE_URL = chrome.runtime.getURL('pages/blocked.html');

// Default blocked domains
const DEFAULT_BLOCKED_DOMAINS = [
  'pornhub.com', 'xvideos.com', 'xnxx.com', 'xhamster.com', 'redtube.com',
  'youporn.com', 'tube8.com', 'spankbang.com', 'eporner.com', 'beeg.com',
  'tnaflix.com', 'drtuber.com', 'nuvid.com', 'porntrex.com', 'txxx.com',
  'hclips.com', 'vporn.com', 'fuq.com', 'bravotube.net', 'fapster.xxx',
  'tiktok.com', 'instagram.com', 'twitter.com', 'x.com',
  'reddit.com', 'facebook.com', 'snapchat.com', 'youtube.com'
];

const DEFAULT_BLOCKED_KEYWORDS = [
  'porn', 'pornstar', 'xxx', 'nude', 'naked', 'sex video',
  'adult video', 'hentai', 'onlyfans', 'nsfw'
];

// Hash password using SHA-256
async function hashPassword(password) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + 'MINDLOCK_SALT_v1');
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Verify password against stored hash
async function verifyPassword(password) {
  const { passwordHash } = await chrome.storage.local.get('passwordHash');
  if (!passwordHash) return false;
  const inputHash = await hashPassword(password);
  return inputHash === passwordHash;
}

// Check if a URL should be blocked
async function shouldBlockUrl(url) {
  try {
    const { blockedDomains = [], isLocked = false } = await chrome.storage.local.get(['blockedDomains', 'isLocked']);
    if (!isLocked) return false;

    const urlObj = new URL(url);
    const hostname = urlObj.hostname.replace('www.', '');

    return blockedDomains.some(domain => {
      const cleanDomain = domain.replace('www.', '');
      return hostname === cleanDomain || hostname.endsWith('.' + cleanDomain);
    });
  } catch {
    return false;
  }
}

// Update dynamic blocking rules
async function updateBlockingRules() {
  const { blockedDomains = [], isLocked = false } = await chrome.storage.local.get(['blockedDomains', 'isLocked']);

  // Remove all existing dynamic rules
  const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
  const removeIds = existingRules.map(r => r.id);
  if (removeIds.length > 0) {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: removeIds });
  }

  if (!isLocked || blockedDomains.length === 0) return;

  const rules = blockedDomains.map((domain, index) => ({
    id: index + 1,
    priority: 1,
    action: {
      type: 'redirect',
      redirect: { url: BLOCKED_PAGE_URL }
    },
    condition: {
      urlFilter: `||${domain}^`,
      resourceTypes: ['main_frame']
    }
  }));

  // Add www variants
  const wwwRules = blockedDomains.map((domain, index) => ({
    id: blockedDomains.length + index + 1,
    priority: 1,
    action: {
      type: 'redirect',
      redirect: { url: BLOCKED_PAGE_URL }
    },
    condition: {
      urlFilter: `||www.${domain}^`,
      resourceTypes: ['main_frame']
    }
  }));

  try {
    await chrome.declarativeNetRequest.updateDynamicRules({
      addRules: [...rules, ...wwwRules]
    });
  } catch (e) {
    console.error('Rule update error:', e);
  }
}

// Check timer and auto-unlock if expired
async function checkTimer() {
  const { lockEndTime, isLocked } = await chrome.storage.local.get(['lockEndTime', 'isLocked']);
  if (!isLocked || !lockEndTime) return;

  if (Date.now() >= lockEndTime) {
    await chrome.storage.local.set({
      isLocked: false,
      lockEndTime: null,
      lockStartTime: null
    });
    await updateBlockingRules();
    console.log('MindLock: Timer expired. Lock released.');
  }
}

// Initialize lock (called from popup)
async function initializeLock(password, durationDays, domains, keywords) {
  const hash = await hashPassword(password);
  const now = Date.now();
  const endTime = now + (durationDays * 24 * 60 * 60 * 1000);

  await chrome.storage.local.set({
    passwordHash: hash,
    isLocked: true,
    lockStartTime: now,
    lockEndTime: endTime,
    lockDurationDays: durationDays,
    blockedDomains: domains,
    blockedKeywords: keywords
  });

  await updateBlockingRules();
  return { success: true, endTime };
}

// Attempt unlock with password (only works if timer expired)
async function attemptUnlock(password) {
  const { lockEndTime, isLocked } = await chrome.storage.local.get(['lockEndTime', 'isLocked']);

  if (!isLocked) return { success: true, message: 'Already unlocked' };

  // Check timer first
  if (Date.now() < lockEndTime) {
    const remaining = lockEndTime - Date.now();
    const days = Math.floor(remaining / (1000 * 60 * 60 * 24));
    const hours = Math.floor((remaining % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    return {
      success: false,
      message: `Timer not expired. ${days}d ${hours}h remaining. Password accepted but timer must expire first.`,
      timerActive: true,
      remaining
    };
  }

  const valid = await verifyPassword(password);
  if (!valid) return { success: false, message: 'Wrong password.' };

  await chrome.storage.local.set({ isLocked: false, lockEndTime: null, lockStartTime: null });
  await updateBlockingRules();
  return { success: true, message: 'Unlocked.' };
}

// Listen for messages from popup and content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    switch (message.action) {
      case 'initLock':
        sendResponse(await initializeLock(
          message.password,
          message.durationDays,
          message.domains,
          message.keywords
        ));
        break;

      case 'attemptUnlock':
        sendResponse(await attemptUnlock(message.password));
        break;

      case 'getStatus':
        const status = await chrome.storage.local.get([
          'isLocked', 'lockEndTime', 'lockStartTime', 'lockDurationDays',
          'blockedDomains', 'blockedKeywords', 'passwordHash'
        ]);
        sendResponse(status);
        break;

      case 'checkUrl':
        sendResponse({ blocked: await shouldBlockUrl(message.url) });
        break;

      case 'checkTimer':
        await checkTimer();
        sendResponse({ done: true });
        break;

      default:
        sendResponse({ error: 'Unknown action' });
    }
  })();
  return true; // Keep message channel open for async
});

// Set up periodic timer check every 5 minutes
chrome.alarms.create('timerCheck', { periodInMinutes: 5 });
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'timerCheck') {
    await checkTimer();
  }
});

// Check on startup
chrome.runtime.onStartup.addListener(async () => {
  await checkTimer();
  await updateBlockingRules();
});

chrome.runtime.onInstalled.addListener(async () => {
  const { blockedDomains } = await chrome.storage.local.get('blockedDomains');
  if (!blockedDomains) {
    await chrome.storage.local.set({
      blockedDomains: DEFAULT_BLOCKED_DOMAINS,
      blockedKeywords: DEFAULT_BLOCKED_KEYWORDS,
      isLocked: false
    });
  }
  await updateBlockingRules();
});
