// MindLock Background Service Worker v1.1
// Handles blocking, timer management, schedule mode, and YouTube allowlist

const BLOCKED_PAGE_URL = chrome.runtime.getURL('pages/blocked.html');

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

async function verifyPassword(password) {
  const { passwordHash } = await chrome.storage.local.get('passwordHash');
  if (!passwordHash) return false;
  const inputHash = await hashPassword(password);
  return inputHash === passwordHash;
}

// Check if current time is within the blocked schedule
// scheduleMode: 'always' | 'hours'
// scheduleStart/scheduleEnd: hour in 0-23 (e.g. 9 and 18 = 9am to 6pm)
function isWithinSchedule(scheduleMode, scheduleStart, scheduleEnd) {
  if (scheduleMode !== 'hours') return true; // 'always' = always block
  const now = new Date();
  const hour = now.getHours();
  if (scheduleStart <= scheduleEnd) {
    return hour >= scheduleStart && hour < scheduleEnd;
  } else {
    // Overnight range e.g. 22 to 6
    return hour >= scheduleStart || hour < scheduleEnd;
  }
}

// Check if a YouTube URL is in the allowlist
// allowlist entries can be full URLs or partial paths like /watch?v=abc or @channelname
function isYouTubeAllowed(url, ytAllowlist) {
  if (!ytAllowlist || ytAllowlist.length === 0) return false;
  try {
    const urlObj = new URL(url);
    if (!urlObj.hostname.replace('www.', '').includes('youtube.com')) return false;
    const fullPath = urlObj.pathname + urlObj.search;
    return ytAllowlist.some(entry => {
      const clean = entry.trim().replace(/^https?:\/\/(www\.)?youtube\.com/, '');
      return clean && fullPath.startsWith(clean);
    });
  } catch {
    return false;
  }
}

// Check if a URL should be blocked
async function shouldBlockUrl(url) {
  try {
    if (url.startsWith(BLOCKED_PAGE_URL)) return false;
    const data = await chrome.storage.local.get([
      'blockedDomains', 'isLocked', 'scheduleMode', 'scheduleStart', 'scheduleEnd', 'ytAllowlist'
    ]);
    if (!data.isLocked) return false;

    const scheduleMode = data.scheduleMode || 'always';
    const scheduleStart = data.scheduleStart !== undefined ? data.scheduleStart : 9;
    const scheduleEnd = data.scheduleEnd !== undefined ? data.scheduleEnd : 18;

    if (!isWithinSchedule(scheduleMode, scheduleStart, scheduleEnd)) return false;

    const urlObj = new URL(url);
    const hostname = urlObj.hostname.replace('www.', '');
    const blockedDomains = data.blockedDomains || [];

    const isDomainBlocked = blockedDomains.some(domain => {
      const cleanDomain = domain.replace('www.', '');
      return hostname === cleanDomain || hostname.endsWith('.' + cleanDomain);
    });

    if (!isDomainBlocked) return false;

    // YouTube allowlist check
    if (hostname.includes('youtube.com')) {
      if (isYouTubeAllowed(url, data.ytAllowlist)) return false;
    }

    return true;
  } catch {
    return false;
  }
}

// Update dynamic blocking rules
async function updateBlockingRules() {
  const data = await chrome.storage.local.get([
    'blockedDomains', 'isLocked', 'scheduleMode', 'scheduleStart', 'scheduleEnd', 'ytAllowlist'
  ]);

  const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
  const removeIds = existingRules.map(r => r.id);
  if (removeIds.length > 0) {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: removeIds });
  }

  const isLocked = data.isLocked || false;
  const blockedDomains = data.blockedDomains || [];
  const scheduleMode = data.scheduleMode || 'always';
  const scheduleStart = data.scheduleStart !== undefined ? data.scheduleStart : 9;
  const scheduleEnd = data.scheduleEnd !== undefined ? data.scheduleEnd : 18;

  if (!isLocked || blockedDomains.length === 0) return;
  if (!isWithinSchedule(scheduleMode, scheduleStart, scheduleEnd)) return;

  const ytAllowlist = data.ytAllowlist || [];
  const rules = [];
  let ruleId = 1;

  for (const domain of blockedDomains) {
    const isYT = domain.replace('www.', '') === 'youtube.com';

    if (isYT && ytAllowlist.length > 0) {
      // For YouTube with an allowlist, we skip the declarativeNetRequest rule
      // and rely on content script + shouldBlockUrl for finer URL matching
      continue;
    }

    rules.push({
      id: ruleId++,
      priority: 1,
      action: { type: 'redirect', redirect: { url: BLOCKED_PAGE_URL } },
      condition: { urlFilter: '||' + domain + '^', resourceTypes: ['main_frame'] }
    });
    rules.push({
      id: ruleId++,
      priority: 1,
      action: { type: 'redirect', redirect: { url: BLOCKED_PAGE_URL } },
      condition: { urlFilter: '||www.' + domain + '^', resourceTypes: ['main_frame'] }
    });
  }

  try {
    if (rules.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({ addRules: rules });
    }
  } catch (e) {
    console.error('Rule update error:', e);
  }
}

// Check timer and auto-unlock or refresh schedule
async function checkTimer() {
  const { lockEndTime, isLocked } = await chrome.storage.local.get(['lockEndTime', 'isLocked']);
  if (!isLocked || !lockEndTime) return;

  if (Date.now() >= lockEndTime) {
    await chrome.storage.local.set({ isLocked: false, lockEndTime: null, lockStartTime: null });
    await updateBlockingRules();
    console.log('MindLock: Timer expired. Lock released.');
  } else {
    // Refresh rules in case schedule window changed
    await updateBlockingRules();
  }
}

// Initialize lock
async function initializeLock(password, durationDays, domains, keywords, scheduleMode, scheduleStart, scheduleEnd, ytAllowlist) {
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
    blockedKeywords: keywords,
    scheduleMode: scheduleMode || 'always',
    scheduleStart: scheduleStart !== undefined ? scheduleStart : 9,
    scheduleEnd: scheduleEnd !== undefined ? scheduleEnd : 18,
    ytAllowlist: ytAllowlist || []
  });

  await updateBlockingRules();
  return { success: true, endTime };
}

// Attempt unlock
async function attemptUnlock(password) {
  const { lockEndTime, isLocked } = await chrome.storage.local.get(['lockEndTime', 'isLocked']);
  if (!isLocked) return { success: true, message: 'Already unlocked' };

  if (Date.now() < lockEndTime) {
    const remaining = lockEndTime - Date.now();
    const days = Math.floor(remaining / (1000 * 60 * 60 * 24));
    const hours = Math.floor((remaining % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    return {
      success: false,
      message: 'Timer not expired. ' + days + 'd ' + hours + 'h remaining. Password accepted but timer must expire first.',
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

// Message listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    switch (message.action) {
      case 'initLock':
        sendResponse(await initializeLock(
          message.password,
          message.durationDays,
          message.domains,
          message.keywords,
          message.scheduleMode,
          message.scheduleStart,
          message.scheduleEnd,
          message.ytAllowlist
        ));
        break;

      case 'attemptUnlock':
        sendResponse(await attemptUnlock(message.password));
        break;

      case 'getStatus':
        const status = await chrome.storage.local.get([
          'isLocked', 'lockEndTime', 'lockStartTime', 'lockDurationDays',
          'blockedDomains', 'blockedKeywords', 'passwordHash',
          'scheduleMode', 'scheduleStart', 'scheduleEnd', 'ytAllowlist'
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
  return true;
});

chrome.alarms.create('timerCheck', { periodInMinutes: 5 });
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'timerCheck') await checkTimer();
});

chrome.runtime.onStartup.addListener(async () => {
  await checkTimer();
  await updateBlockingRules();
});

chrome.runtime.onInstalled.addListener(async () => {
  const { blockedDomains } = await chrome.storage.local.get('blockedDomains');
  if (!blockedDomains) {
    // Fresh install — set defaults
    await chrome.storage.local.set({
      blockedDomains: DEFAULT_BLOCKED_DOMAINS,
      blockedKeywords: DEFAULT_BLOCKED_KEYWORDS,
      isLocked: false,
      scheduleMode: 'always',
      scheduleStart: 9,
      scheduleEnd: 18,
      ytAllowlist: []
    });
  } else {
    // Reinstall — check if timer expired while extension was uninstalled
    await checkTimer();
  }
  await updateBlockingRules();
});
