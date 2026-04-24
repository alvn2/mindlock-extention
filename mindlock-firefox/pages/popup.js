// MindLock Popup JS v1.1

const DEFAULT_DOMAINS = [
  'pornhub.com', 'xvideos.com', 'xnxx.com', 'xhamster.com', 'redtube.com',
  'youporn.com', 'tube8.com', 'spankbang.com', 'eporner.com', 'beeg.com',
  'tnaflix.com', 'drtuber.com', 'nuvid.com', 'porntrex.com', 'txxx.com',
  'hclips.com', 'vporn.com', 'fuq.com', 'bravotube.net', 'fapster.xxx',
  'tiktok.com', 'instagram.com', 'twitter.com', 'x.com',
  'reddit.com', 'facebook.com', 'snapchat.com', 'youtube.com'
];

const DEFAULT_KEYWORDS = [
  'porn', 'pornstar', 'xxx', 'nude', 'naked',
  'sex video', 'adult video', 'hentai', 'onlyfans', 'nsfw'
];

let currentDomains = [...DEFAULT_DOMAINS];
let currentYtAllowlist = [];

// ===== INIT =====
async function init() {
  await chrome.runtime.sendMessage({ action: 'checkTimer' });
  const status = await chrome.runtime.sendMessage({ action: 'getStatus' });
  if (status.isLocked) {
    showLockedView(status);
  } else {
    showSetupView(status);
  }
}

// ===== LOCKED VIEW =====
function showLockedView(status) {
  document.getElementById('view-setup').classList.remove('active');
  document.getElementById('view-locked').classList.add('active');

  const badge = document.getElementById('status-badge');
  badge.textContent = 'LOCKED';
  badge.className = 'status-badge locked';

  // Live countdown
  function updateCountdown() {
    const now = Date.now();
    const remaining = Math.max(0, status.lockEndTime - now);
    const days = Math.floor(remaining / (1000 * 60 * 60 * 24));
    const hours = Math.floor((remaining % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const mins = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
    const secs = Math.floor((remaining % (1000 * 60)) / 1000);
    document.getElementById('countdown-display').textContent =
      days + 'd ' + String(hours).padStart(2,'0') + 'h ' +
      String(mins).padStart(2,'0') + 'm ' + String(secs).padStart(2,'0') + 's';
  }
  updateCountdown();
  setInterval(updateCountdown, 1000);

  const unlockDate = new Date(status.lockEndTime).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
  });
  document.getElementById('unlock-date-display').textContent = unlockDate;

  if (status.lockStartTime && status.lockEndTime) {
    const total = status.lockEndTime - status.lockStartTime;
    const elapsed = Date.now() - status.lockStartTime;
    const pct = Math.min(100, Math.max(0, (elapsed / total) * 100));
    document.getElementById('progress-fill').style.width = pct + '%';
  }

  // Schedule info
  const scheduleEl = document.getElementById('schedule-info');
  if (scheduleEl) {
    if (status.scheduleMode === 'hours') {
      const fmt = h => { const ampm = h >= 12 ? 'pm' : 'am'; return (h % 12 || 12) + ampm; };
      scheduleEl.textContent = 'Schedule: ' + fmt(status.scheduleStart) + ' – ' + fmt(status.scheduleEnd);
    } else {
      scheduleEl.textContent = 'Schedule: Always on';
    }
  }

  const pills = document.getElementById('locked-domain-pills');
  pills.innerHTML = '';
  (status.blockedDomains || []).forEach(domain => {
    const pill = document.createElement('div');
    pill.className = 'domain-pill';
    pill.textContent = domain;
    pills.appendChild(pill);
  });

  // YouTube allowlist in locked view
  const ytSection = document.getElementById('locked-yt-section');
  if (ytSection && status.ytAllowlist && status.ytAllowlist.length > 0) {
    ytSection.style.display = 'block';
    const ytList = document.getElementById('locked-yt-list');
    ytList.innerHTML = '';
    status.ytAllowlist.forEach(entry => {
      const pill = document.createElement('div');
      pill.className = 'domain-pill';
      pill.textContent = entry;
      ytList.appendChild(pill);
    });
  }

  document.getElementById('unlock-btn').addEventListener('click', async () => {
    const password = document.getElementById('unlock-password').value.trim();
    if (!password) return;
    const result = await chrome.runtime.sendMessage({ action: 'attemptUnlock', password });
    const errorEl = document.getElementById('unlock-error');
    const successEl = document.getElementById('unlock-success');
    if (result.success) {
      successEl.textContent = '✓ Unlocked. Reload any tabs.';
      successEl.style.display = 'block';
      errorEl.style.display = 'none';
      setTimeout(() => init(), 1000);
    } else {
      errorEl.textContent = result.message;
      errorEl.style.display = 'block';
      successEl.style.display = 'none';
    }
  });
}

// ===== SETUP VIEW =====
function showSetupView(status) {
  if (status.blockedDomains && status.blockedDomains.length > 0) {
    currentDomains = [...status.blockedDomains];
  }
  if (status.ytAllowlist) {
    currentYtAllowlist = [...status.ytAllowlist];
  }

  renderDomainList();
  renderYtAllowlist();
  updateUnlockPreview();

  if (status.blockedKeywords) {
    document.getElementById('keywords-input').value = status.blockedKeywords.join('\n');
  } else {
    document.getElementById('keywords-input').value = DEFAULT_KEYWORDS.join('\n');
  }

  // Schedule mode toggle
  const scheduleSelect = document.getElementById('schedule-mode');
  const scheduleHours = document.getElementById('schedule-hours-row');
  if (scheduleSelect) {
    scheduleSelect.value = status.scheduleMode || 'always';
    scheduleHours.style.display = scheduleSelect.value === 'hours' ? 'flex' : 'none';
    scheduleSelect.addEventListener('change', () => {
      scheduleHours.style.display = scheduleSelect.value === 'hours' ? 'flex' : 'none';
    });
  }

  if (status.scheduleStart !== undefined) {
    const startEl = document.getElementById('schedule-start');
    if (startEl) startEl.value = status.scheduleStart;
  }
  if (status.scheduleEnd !== undefined) {
    const endEl = document.getElementById('schedule-end');
    if (endEl) endEl.value = status.scheduleEnd;
  }

  document.getElementById('duration-days').addEventListener('input', updateUnlockPreview);
  document.getElementById('add-domain-btn').addEventListener('click', addDomain);
  document.getElementById('new-domain').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addDomain();
  });

  const addYtBtn = document.getElementById('add-yt-btn');
  if (addYtBtn) {
    addYtBtn.addEventListener('click', addYtEntry);
    document.getElementById('new-yt-entry').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') addYtEntry();
    });
  }

  document.getElementById('activate-btn').addEventListener('click', activateLock);
}

function updateUnlockPreview() {
  const days = parseInt(document.getElementById('duration-days').value) || 30;
  const unlockDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const formatted = unlockDate.toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
  document.getElementById('unlock-preview').textContent = 'Unlocks: ' + formatted;
}

function renderDomainList() {
  const container = document.getElementById('domain-list');
  container.innerHTML = '';
  currentDomains.forEach((domain, i) => {
    const tag = document.createElement('div');
    tag.className = 'domain-tag';
    const span = document.createElement('span');
    span.textContent = domain;
    const btn = document.createElement('button');
    btn.dataset.i = i;
    btn.title = 'Remove';
    btn.textContent = '×';
    btn.addEventListener('click', () => {
      currentDomains.splice(i, 1);
      renderDomainList();
    });
    tag.appendChild(span);
    tag.appendChild(btn);
    container.appendChild(tag);
  });
}

function renderYtAllowlist() {
  const container = document.getElementById('yt-allowlist');
  if (!container) return;
  container.innerHTML = '';
  currentYtAllowlist.forEach((entry, i) => {
    const tag = document.createElement('div');
    tag.className = 'domain-tag';
    const span = document.createElement('span');
    span.textContent = entry;
    const btn = document.createElement('button');
    btn.title = 'Remove';
    btn.textContent = '×';
    btn.addEventListener('click', () => {
      currentYtAllowlist.splice(i, 1);
      renderYtAllowlist();
    });
    tag.appendChild(span);
    tag.appendChild(btn);
    container.appendChild(tag);
  });
}

function addDomain() {
  const input = document.getElementById('new-domain');
  let val = input.value.trim().toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];
  if (!val || currentDomains.includes(val)) { input.value = ''; return; }
  currentDomains.push(val);
  input.value = '';
  renderDomainList();
}

function addYtEntry() {
  const input = document.getElementById('new-yt-entry');
  let val = input.value.trim();
  // Strip full URL down to path
  val = val.replace(/^https?:\/\/(www\.)?youtube\.com/, '');
  if (!val || currentYtAllowlist.includes(val)) { input.value = ''; return; }
  currentYtAllowlist.push(val);
  input.value = '';
  renderYtAllowlist();
}

async function activateLock() {
  const errorEl = document.getElementById('setup-error');
  errorEl.style.display = 'none';

  const days = parseInt(document.getElementById('duration-days').value);
  const pw = document.getElementById('setup-password').value;
  const pwConfirm = document.getElementById('setup-password-confirm').value;
  const keywordsRaw = document.getElementById('keywords-input').value;
  const scheduleMode = document.getElementById('schedule-mode') ? document.getElementById('schedule-mode').value : 'always';
  const scheduleStart = parseInt(document.getElementById('schedule-start') ? document.getElementById('schedule-start').value : 9);
  const scheduleEnd = parseInt(document.getElementById('schedule-end') ? document.getElementById('schedule-end').value : 18);

  if (!days || days < 1) { showError('Set a valid duration (at least 1 day).'); return; }
  if (!pw || pw.length < 8) { showError('Password must be at least 8 characters.'); return; }
  if (pw !== pwConfirm) { showError("Passwords don't match."); return; }
  if (currentDomains.length === 0) { showError('Add at least one domain to block.'); return; }
  if (scheduleMode === 'hours' && scheduleStart === scheduleEnd) {
    showError('Schedule start and end time cannot be the same.'); return;
  }

  const keywords = keywordsRaw.split('\n').map(k => k.trim()).filter(Boolean);

  const confirmed = confirm(
    '⚠️ FINAL WARNING\n\n' +
    'You are about to lock for ' + days + ' days.\n' +
    'Unlock date: ' + new Date(Date.now() + days * 86400000).toDateString() + '\n\n' +
    'Your password cannot be recovered.\n' +
    'The timer cannot be shortened.\n\n' +
    'Are you absolutely sure?'
  );
  if (!confirmed) return;

  const btn = document.getElementById('activate-btn');
  btn.disabled = true;
  btn.textContent = 'LOCKING...';

  const result = await chrome.runtime.sendMessage({
    action: 'initLock',
    password: pw,
    durationDays: days,
    domains: currentDomains,
    keywords,
    scheduleMode,
    scheduleStart,
    scheduleEnd,
    ytAllowlist: currentYtAllowlist
  });

  if (result.success) {
    init();
  } else {
    showError('Something went wrong. Try again.');
    btn.disabled = false;
    btn.textContent = 'ACTIVATE LOCK';
  }
}

function showError(msg) {
  const el = document.getElementById('setup-error');
  el.textContent = msg;
  el.style.display = 'block';
}

init();
