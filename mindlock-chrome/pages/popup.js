// MindLock Popup JS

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

// ===== INIT =====
async function init() {
  // Trigger a timer check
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

  // Countdown
  const now = Date.now();
  const remaining = Math.max(0, status.lockEndTime - now);
  const daysRemaining = Math.ceil(remaining / (1000 * 60 * 60 * 24));
  document.getElementById('countdown-display').textContent = daysRemaining;

  // Unlock date
  const unlockDate = new Date(status.lockEndTime).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
  });
  document.getElementById('unlock-date-display').textContent = unlockDate;

  // Progress bar (how much time has passed)
  if (status.lockStartTime && status.lockEndTime) {
    const total = status.lockEndTime - status.lockStartTime;
    const elapsed = now - status.lockStartTime;
    const pct = Math.min(100, Math.max(0, (elapsed / total) * 100));
    document.getElementById('progress-fill').style.width = pct + '%';
  }

  // Domain pills
  const pills = document.getElementById('locked-domain-pills');
  pills.innerHTML = '';
  (status.blockedDomains || []).forEach(domain => {
    const pill = document.createElement('div');
    pill.className = 'domain-pill';
    pill.textContent = domain;
    pills.appendChild(pill);
  });

  // Unlock attempt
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
  // Load saved domains or defaults
  if (status.blockedDomains && status.blockedDomains.length > 0) {
    currentDomains = [...status.blockedDomains];
  }

  renderDomainList();
  updateUnlockPreview();

  // Keywords
  if (status.blockedKeywords) {
    document.getElementById('keywords-input').value = status.blockedKeywords.join('\n');
  } else {
    document.getElementById('keywords-input').value = DEFAULT_KEYWORDS.join('\n');
  }

  // Duration preview
  document.getElementById('duration-days').addEventListener('input', updateUnlockPreview);

  // Add domain
  document.getElementById('add-domain-btn').addEventListener('click', addDomain);
  document.getElementById('new-domain').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addDomain();
  });

  // Activate
  document.getElementById('activate-btn').addEventListener('click', activateLock);
}

function updateUnlockPreview() {
  const days = parseInt(document.getElementById('duration-days').value) || 30;
  const unlockDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const formatted = unlockDate.toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
  document.getElementById('unlock-preview').textContent = `Unlocks: ${formatted}`;
}

function renderDomainList() {
  const container = document.getElementById('domain-list');
  container.innerHTML = '';
  currentDomains.forEach((domain, i) => {
    const tag = document.createElement('div');
    tag.className = 'domain-tag';
    tag.innerHTML = `<span>${domain}</span><button data-i="${i}" title="Remove">×</button>`;
    tag.querySelector('button').addEventListener('click', () => {
      currentDomains.splice(i, 1);
      renderDomainList();
    });
    container.appendChild(tag);
  });
}

function addDomain() {
  const input = document.getElementById('new-domain');
  let val = input.value.trim().toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];

  if (!val || currentDomains.includes(val)) {
    input.value = '';
    return;
  }

  currentDomains.push(val);
  input.value = '';
  renderDomainList();
}

async function activateLock() {
  const errorEl = document.getElementById('setup-error');
  errorEl.style.display = 'none';

  const days = parseInt(document.getElementById('duration-days').value);
  const pw = document.getElementById('setup-password').value;
  const pwConfirm = document.getElementById('setup-password-confirm').value;
  const keywordsRaw = document.getElementById('keywords-input').value;

  // Validations
  if (!days || days < 1) {
    showError('Set a valid duration (at least 1 day).');
    return;
  }
  if (!pw || pw.length < 8) {
    showError('Password must be at least 8 characters.');
    return;
  }
  if (pw !== pwConfirm) {
    showError('Passwords don\'t match.');
    return;
  }
  if (currentDomains.length === 0) {
    showError('Add at least one domain to block.');
    return;
  }

  const keywords = keywordsRaw.split('\n').map(k => k.trim()).filter(Boolean);

  // Final confirmation
  const confirmed = confirm(
    `⚠️ FINAL WARNING\n\n` +
    `You are about to lock for ${days} days.\n` +
    `Unlock date: ${new Date(Date.now() + days * 86400000).toDateString()}\n\n` +
    `Your password cannot be recovered.\n` +
    `The timer cannot be shortened.\n\n` +
    `Are you absolutely sure?`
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
    keywords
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
