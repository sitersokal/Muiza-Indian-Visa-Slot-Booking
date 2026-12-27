/**
 * MV3 service worker (module).
 * - message protocol hub (typed by convention, documented in docs/architecture.md)
 * - credential decryption ONLY here / in popup — never persisted to content scripts
 */
import { getPassword, migrateLegacySecrets } from './vault.js';

/** FIFO chain for log writes (prevents lost updates under concurrency). */
let logChain = Promise.resolve();

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ isRunning: false, autoFill: false, autoPay: true, logs: [] });
  migrateLegacySecrets().catch(() => {});
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  const respond = (value) => {
    try { sendResponse(value); } catch (e) { /* context invalidated */ }
  };

  if (request.action === 'getStorage') {
    chrome.storage.local.get(request.keys || null)
      .then((data) => respond({ success: true, data }))
      .catch((err) => respond({ success: false, error: String(err && err.message) }));
    return true;
  }

  if (request.action === 'setStorage') {
    chrome.storage.local.set(request.data)
      .then(() => respond({ success: true }))
      .catch((err) => respond({ success: false, error: String(err && err.message) }));
    return true;
  }

  if (request.action === 'addLog') {
    // Serialize read-modify-write so concurrent messages never drop entries.
    logChain = logChain
      .then(async () => {
        const result = await chrome.storage.local.get(['logs']);
        const logs = result.logs || [];
        logs.unshift({
          level: request.level,
          message: String(request.message || '').slice(0, 500),
          time: new Date().toLocaleTimeString(),
        });
        if (logs.length > 100) logs.pop();
        await chrome.storage.local.set({ logs });
      })
      .then(() => respond({ success: true }))
      .catch(() => respond({ success: false }));
    return true;
  }

  if (request.action === 'getLogs') {
    chrome.storage.local.get(['logs'])
      .then((result) => respond({ success: true, logs: result.logs || [] }))
      .catch(() => respond({ success: false, logs: [] }));
    return true;
  }

  if (request.action === 'clearLogs') {
    chrome.storage.local.set({ logs: [] })
      .then(() => respond({ success: true }))
      .catch(() => respond({ success: false }));
    return true;
  }

  /**
   * Decrypt credentials for immediate use.
   * Plaintext exists only in the message response (in-memory), never in storage.
   */
  if (request.action === 'getCredentials') {
    const n = Number(request.profile) || 1;
    Promise.all([
      chrome.storage.local.get(['p' + n + 'Name', 'p' + n + 'Email', 'email']),
      getPassword(n),
    ]).then(([s, password]) => {
      const email = s['p' + n + 'Email'] || (n === 1 ? s.email : '');
      if (!email || !password) {
        respond({ ok: false, error: 'credentials_missing' });
        return;
      }
      respond({
        ok: true,
        profile: n,
        name: s['p' + n + 'Name'] || ('Profile ' + n),
        email,
        password,
      });
    }).catch(() => respond({ ok: false, error: 'decrypt_failed' }));
    return true;
  }

  return false;
});
