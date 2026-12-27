/**
 * Extension secret vault.
 * Passwords are encrypted with AES-256-GCM using a NON-EXTRACTABLE
 * WebCrypto key stored in IndexedDB. The key cannot be exported, so
 * reading storage/IndexedDB dumps alone never reveals the password.
 *
 * Used by: background service worker (module) + popup (module script).
 * Content scripts never touch the vault — they receive credentials
 * ephemerally via runtime messages.
 */

const DB_NAME = 'ivac_vault';
const DB_VERSION = 1;
const STORE = 'keys';
const KEY_ID = 'aes_main';
const ENC_PREFIX = 'v1:';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    let request;
    try {
      request = fn(store);
    } catch (e) {
      reject(e);
      return;
    }
    let value;
    if (request && typeof request === 'object' && 'onsuccess' in request) {
      request.onsuccess = () => { value = request.result; };
      request.onerror = () => reject(request.error);
    }
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('idb_aborted'));
  });
}

async function getAesKey() {
  const existing = await withStore('readonly', (s) => s.get(KEY_ID));
  if (existing) return existing; // CryptoKey (non-extractable) — cloneable via IDB
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await withStore('readwrite', (s) => s.put(key, KEY_ID));
  return key;
}

function b64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function unb64(str) {
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function encryptPassword(plain) {
  if (!plain) return '';
  const key = await getAesKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain));
  return `${ENC_PREFIX}${b64(iv)}:${b64(ct)}`;
}

export async function decryptPassword(stored) {
  if (!stored) return '';
  if (!stored.startsWith(ENC_PREFIX)) return stored; // legacy plaintext (pre-vault)
  try {
    const [, ivB64, ctB64] = stored.split(':');
    const key = await getAesKey();
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64(ivB64) },
      key,
      unb64(ctB64),
    );
    return new TextDecoder().decode(pt);
  } catch {
    return '';
  }
}

export async function savePassword(profileN, plain) {
  const enc = await encryptPassword(plain);
  const key = `p${profileN}PassEnc`;
  await chrome.storage.local.set({ [key]: enc });
  // Never keep plaintext alongside the ciphertext.
  await chrome.storage.local.remove([`p${profileN}Pass`]);
}

export async function hasPassword(profileN) {
  const s = await chrome.storage.local.get([`p${profileN}PassEnc`, `p${profileN}Pass`]);
  return Boolean(s[`p${profileN}PassEnc`] || s[`p${profileN}Pass`]);
}

export async function getPassword(profileN) {
  const s = await chrome.storage.local.get([`p${profileN}PassEnc`, `p${profileN}Pass`]);
  if (s[`p${profileN}PassEnc`]) return decryptPassword(s[`p${profileN}PassEnc`]);
  return s[`p${profileN}Pass`] || ''; // legacy
}

/** Lazy migration: encrypt any plaintext passwords, then delete plaintext. */
export async function migrateLegacySecrets() {
  const keys = ['password', 'p1Pass', 'p2Pass', 'p3Pass'];
  const s = await chrome.storage.local.get(keys);
  const updates = {};
  const removals = [];

  if (s.password) {
    updates.p1PassEnc = await encryptPassword(s.password);
    removals.push('password');
  }
  for (const n of [1, 2, 3]) {
    const plain = s[`p${n}Pass`];
    if (plain) {
      updates[`p${n}PassEnc`] = await encryptPassword(plain);
      removals.push(`p${n}Pass`);
    }
  }
  if (Object.keys(updates).length) await chrome.storage.local.set(updates);
  if (removals.length) await chrome.storage.local.remove(removals);
  return { encrypted: Object.keys(updates).length, removed: removals.length };
}
