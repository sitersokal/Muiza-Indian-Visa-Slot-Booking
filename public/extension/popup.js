import { savePassword, hasPassword, migrateLegacySecrets } from './vault.js';

let isRunning = false;
let activeProfile = 1;

// ---------- Safe messaging (no "Receiving end does not exist" crashes) ----------
function safeRuntimeSend(message) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) resolve({ success: false, error: chrome.runtime.lastError.message });
        else resolve(response || { success: false, error: 'no response' });
      });
    } catch (e) {
      resolve({ success: false, error: e.message });
    }
  });
}

async function getActiveIvacTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (tab && tab.url && tab.url.includes('ivacbd.com')) return tab;
    const all = await chrome.tabs.query({ currentWindow: true });
    return (all || []).find((t) => t.url && t.url.includes('ivacbd.com')) || null;
  } catch (e) {
    return null;
  }
}

function getStorage(keys) {
  return new Promise((resolve) => {
    try { chrome.storage.local.get(keys, (r) => resolve(r || {})); } catch (e) { resolve({}); }
  });
}

function setStorage(data) {
  return new Promise((resolve) => {
    try { chrome.storage.local.set(data, () => resolve(true)); } catch (e) { resolve(false); }
  });
}

async function addLog(level, message) {
  return safeRuntimeSend({ action: 'addLog', level, message });
}

async function getLogs() {
  const res = await safeRuntimeSend({ action: 'getLogs' });
  return res.logs || [];
}

// ---------- Profile model ----------
// p{n}Name, p{n}Email, p{n}PassEnc (vault) + p{n}File{i}* per-profile folder
function profileKeys(n) {
  const keys = ['p' + n + 'Name', 'p' + n + 'Email', 'p' + n + 'PassEnc'];
  for (let i = 0; i < 4; i++) keys.push('p' + n + 'File' + i + 'Name', 'p' + n + 'File' + i + 'Data', 'p' + n + 'File' + i + 'Type');
  return keys;
}

async function migrateLegacy() {
  await migrateLegacySecrets(); // encrypts plaintext passwords, deletes plaintext
  const legacyKeys = ['email', 'webfileName0', 'webfileData0', 'webfileType0'];
  for (let i = 1; i < 4; i++) legacyKeys.push('webfileName' + i, 'webfileData' + i, 'webfileType' + i);
  const legacy = await getStorage(legacyKeys);
  const p1f = await getStorage(['p1File0Name']);
  if (!p1f.p1File0Name && legacy.webfileName0) {
    const data = {};
    for (let i = 0; i < 4; i++) {
      if (legacy['webfileName' + i]) {
        data['p1File' + i + 'Name'] = legacy['webfileName' + i];
        data['p1File' + i + 'Data'] = legacy['webfileData' + i];
        data['p1File' + i + 'Type'] = legacy['webfileType' + i];
      }
    }
    await setStorage(data);
  }
}

async function loadProfile(n) {
  activeProfile = n;
  await setStorage({ activeProfile: n });

  const stored = await getStorage(profileKeys(n));
  const name = stored['p' + n + 'Name'] || '';
  const email = stored['p' + n + 'Email'] || '';
  const passwordSaved = await hasPassword(n);

  const nameInput = document.getElementById('profileNameInput');
  const emailInput = document.getElementById('emailInput');
  const passInput = document.getElementById('passwordInput');
  nameInput.value = name;
  emailInput.value = email;
  passInput.value = passwordSaved ? '••••••••' : '';
  passInput.dataset.saved = passwordSaved ? '1' : '';

  const okBg = '#f0fdf4', okBd = '#86efac';
  nameInput.style.background = name ? okBg : '#fff';
  nameInput.style.borderColor = name ? okBd : '#cbd5e1';
  emailInput.style.background = email ? okBg : '#fff';
  emailInput.borderColor = email ? okBd : '#cbd5e1';
  emailInput.style.borderColor = email ? okBd : '#cbd5e1';
  passInput.style.background = passwordSaved ? okBg : '#fff';
  passInput.style.borderColor = passwordSaved ? okBd : '#cbd5e1';
  if (passwordSaved) passInput.placeholder = 'Saved (encrypted) — type to replace';

  const others = await getStorage(['p1Name', 'p2Name', 'p3Name']);
  let fileCount = 0;
  for (let i = 0; i < 4; i++) {
    const fn = stored['p' + n + 'File' + i + 'Name'];
    const el = document.getElementById('fileStatus' + i);
    if (fn) { fileCount++; if (el) { el.textContent = '✓ ' + fn; el.style.color = '#059669'; } }
    else if (el) el.textContent = '';
  }
  for (let p = 1; p <= 3; p++) {
    const tab = document.getElementById('ptab' + p);
    if (!tab) continue;
    const pn = p === n ? name : others['p' + p + 'Name'];
    tab.textContent = pn || ('Profile ' + p);
    tab.classList.toggle('active', p === n);
  }

  updateReadiness(email, passwordSaved, fileCount);
}

function updateReadiness(email, passwordSaved, fileCount) {
  const rc = document.getElementById('readyCreds');
  const rf = document.getElementById('readyFiles');
  if (rc) {
    if (email && passwordSaved) { rc.textContent = '✓ Login saved (encrypted)'; rc.className = 'ok'; }
    else { rc.textContent = '✗ Login not saved'; rc.className = 'no'; }
  }
  if (rf) {
    rf.textContent = (fileCount > 0 ? '✓ ' : '✗ ') + fileCount + '/4 files';
    rf.className = fileCount > 0 ? 'ok' : 'no';
  }
}

function updateUI() {
  const badge = document.getElementById('statusBadge');
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  if (isRunning) {
    badge.className = 'badge badge-run';
    badge.innerHTML = '<span class="dot dot-g"></span><span>Running</span>';
    startBtn.style.display = 'none';
    stopBtn.style.display = 'flex';
  } else {
    badge.className = 'badge badge-stop';
    badge.innerHTML = '<span class="dot dot-n"></span><span>Stopped</span>';
    startBtn.style.display = 'flex';
    stopBtn.style.display = 'none';
  }
}

async function renderLogs() {
  const logs = await getLogs();
  const container = document.getElementById('logsContainer');
  if (!container) return;
  if (!logs.length) { container.innerHTML = '<div class="log-entry">No logs yet</div>'; return; }
  container.innerHTML = logs.slice(0, 20).map((log) => {
    const cls = log.level === 'success' ? 'log-success' : log.level === 'error' ? 'log-error' : log.level === 'warn' ? 'log-warn' : '';
    return '<div class="log-entry ' + cls + '">[' + log.time + '] ' + log.message + '</div>';
  }).join('');
}

async function init() {
  await migrateLegacy();
  const keys = ['autoPay', 'autoFill', 'autoPopup', 'soundAlert', 'monthSweep', 'autoAdvance', 'isRunning', 'speedMode', 'uploadDelay', 'preferredDate', 'activeProfile', 'payMethod', 'payAccount'];
  const stored = await getStorage(keys);

  if (stored.autoPay !== undefined) document.getElementById('autoPayToggle').checked = stored.autoPay;
  if (stored.autoFill !== undefined) document.getElementById('autoFillToggle').checked = stored.autoFill;
  if (stored.autoPopup !== undefined) document.getElementById('autoPopupToggle').checked = stored.autoPopup;
  if (stored.soundAlert !== undefined) document.getElementById('soundToggle').checked = stored.soundAlert;
  if (stored.monthSweep !== undefined) document.getElementById('monthSweepToggle').checked = stored.monthSweep;
  if (stored.autoAdvance !== undefined) document.getElementById('autoAdvanceToggle').checked = stored.autoAdvance;
  if (stored.speedMode) document.getElementById('speedModeSelect').value = stored.speedMode;
  if (stored.uploadDelay) document.getElementById('uploadDelaySelect').value = String(stored.uploadDelay);
  if (stored.preferredDate) document.getElementById('preferredDateInput').value = stored.preferredDate;
  if (stored.payMethod) document.getElementById('payMethodSelect').value = stored.payMethod;
  if (stored.payAccount) document.getElementById('payAccountInput').value = stored.payAccount;
  if (stored.isRunning) isRunning = stored.isRunning;

  await loadProfile(stored.activeProfile || 1);

  document.querySelectorAll('.profile-tab').forEach((tab) => {
    tab.addEventListener('click', () => loadProfile(parseInt(tab.dataset.profile)));
  });

  updateUI();
  await renderLogs();
  setInterval(renderLogs, 2000);
}

// ---------- Save profile (name + login, password encrypted) ----------
document.getElementById('saveCredsBtn').addEventListener('click', async () => {
  const name = document.getElementById('profileNameInput').value.trim();
  const email = document.getElementById('emailInput').value.trim();
  const passInput = document.getElementById('passwordInput');
  const password = passInput.value;
  const passwordUntouched = passInput.dataset.saved === '1' && password.includes('•');

  if (!email) { alert('Please enter email'); return; }
  if (!passwordUntouched && !password) { alert('Please enter password'); return; }

  const data = {};
  data['p' + activeProfile + 'Name'] = name || ('Profile ' + activeProfile);
  data['p' + activeProfile + 'Email'] = email;
  await setStorage(data);

  if (!passwordUntouched) {
    await savePassword(activeProfile, password); // AES-GCM, non-extractable key
  }

  ['profileNameInput', 'emailInput', 'passwordInput'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) { el.style.background = '#f0fdf4'; el.style.borderColor = '#86efac'; }
  });

  await addLog('success', 'Profile "' + (name || activeProfile) + '" saved (password encrypted)');
  await loadProfile(activeProfile);
  alert('Profile saved! Password is encrypted locally.');
});

// ---------- Per-profile files ----------
for (let i = 0; i < 4; i++) {
  document.getElementById('uploadBtn' + i).addEventListener('click', () => {
    document.getElementById('fileInput' + i).click();
  });
  document.getElementById('fileInput' + i).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const n = activeProfile;
    const reader = new FileReader();
    reader.onload = async (event) => {
      const data = {};
      data['p' + n + 'File' + i + 'Name'] = file.name;
      data['p' + n + 'File' + i + 'Data'] = event.target.result;
      data['p' + n + 'File' + i + 'Type'] = file.type;
      await setStorage(data);
      await addLog('success', 'Profile ' + n + ' file ' + (i + 1) + ' saved: ' + file.name);
      await loadProfile(n);
      alert('File ' + (i + 1) + ' saved to Profile ' + n + '!');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });
}

// ---------- Settings ----------
document.getElementById('autoPayToggle').addEventListener('change', (e) => setStorage({ autoPay: e.target.checked }));
document.getElementById('autoFillToggle').addEventListener('change', (e) => setStorage({ autoFill: e.target.checked }));
document.getElementById('autoPopupToggle').addEventListener('change', (e) => setStorage({ autoPopup: e.target.checked }));
document.getElementById('soundToggle').addEventListener('change', (e) => setStorage({ soundAlert: e.target.checked }));
document.getElementById('monthSweepToggle').addEventListener('change', (e) => setStorage({ monthSweep: e.target.checked }));
document.getElementById('autoAdvanceToggle').addEventListener('change', async (e) => { await setStorage({ autoAdvance: e.target.checked }); await addLog('info', 'Auto-advance ' + (e.target.checked ? 'enabled' : 'disabled')); });
document.getElementById('speedModeSelect').addEventListener('change', async (e) => { await setStorage({ speedMode: e.target.value }); await addLog('info', 'Speed: ' + e.target.value); });
document.getElementById('uploadDelaySelect').addEventListener('change', (e) => setStorage({ uploadDelay: Number(e.target.value) }));
document.getElementById('preferredDateInput').addEventListener('change', (e) => setStorage({ preferredDate: e.target.value }));
document.getElementById('payMethodSelect').addEventListener('change', async (e) => { await setStorage({ payMethod: e.target.value }); await addLog('info', 'Payment method: ' + e.target.value); });
document.getElementById('payAccountInput').addEventListener('change', (e) => setStorage({ payAccount: e.target.value.trim() }));
document.getElementById('payPinInput').addEventListener('change', (e) => setStorage({ payPin: e.target.value }));

// ---------- Open IVAC & Auto Login ----------
document.getElementById('openIvacBtn').addEventListener('click', async () => {
  const credsOk = await hasPassword(activeProfile);
  const s = await getStorage(['p' + activeProfile + 'Email']);
  if (!s['p' + activeProfile + 'Email'] || !credsOk) {
    alert("Please save this profile's login first!");
    return;
  }
  await setStorage({ autoLoginPending: true });
  await addLog('info', 'Opening IVAC sign-in (Profile ' + activeProfile + ') — auto login armed...');
  try {
    const tab = await getActiveIvacTab();
    if (tab && tab.id) chrome.tabs.update(tab.id, { url: 'https://appointment.ivacbd.com/signin' });
    else chrome.tabs.create({ url: 'https://appointment.ivacbd.com/signin' });
  } catch (e) {
    chrome.tabs.create({ url: 'https://appointment.ivacbd.com/signin' });
  }
  window.close();
});

// ---------- Start / Stop (kill switch target) ----------
document.getElementById('startBtn').addEventListener('click', async () => {
  const s = await getStorage(['p' + activeProfile + 'Email', 'p' + activeProfile + 'File0Name']);
  const credsOk = await hasPassword(activeProfile);
  if (!s['p' + activeProfile + 'Email'] || !credsOk) { alert('Save Profile ' + activeProfile + ' login first!'); return; }
  if (!s['p' + activeProfile + 'File0Name']) { alert('Choose at least the Primary webfile for Profile ' + activeProfile + '!'); return; }

  const tab = await getActiveIvacTab();
  if (!tab || !tab.id) {
    alert('⚠ Open appointment.ivacbd.com first, then press Start again.');
    return;
  }
  const res = await new Promise((resolve) => {
    try {
      chrome.tabs.sendMessage(tab.id, { action: 'startFullAuto' }, (r) => {
        resolve(chrome.runtime.lastError ? { ok: false, error: chrome.runtime.lastError.message } : { ok: true, response: r });
      });
    } catch (e) { resolve({ ok: false, error: e.message }); }
  });
  if (!res.ok) {
    alert('⚠ Could not reach the IVAC page.\nRefresh the IVAC tab (F5) and press Start again.\n\nError: ' + (res.error || 'unknown'));
    return;
  }
  isRunning = true;
  await setStorage({ isRunning: true });
  updateUI();
  await addLog('info', 'Full journey started (Profile ' + activeProfile + ')');
});

document.getElementById('stopBtn').addEventListener('click', async () => {
  const tab = await getActiveIvacTab();
  if (tab && tab.id) {
    try {
      chrome.tabs.sendMessage(tab.id, { action: 'stop' }, () => void chrome.runtime.lastError);
    } catch (e) { /* ignore */ }
  }
  isRunning = false;
  await setStorage({ isRunning: false });
  updateUI();
  await addLog('warn', 'Automation stopped (kill switch)');
});

init();
