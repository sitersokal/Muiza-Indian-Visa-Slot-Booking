(function() {
  'use strict';
  let isRunning = false, shouldStop = false, attemptCount = 0, panel = null, toggleBtn = null, lastAlertTime = 0;

  function getStorage(keys) { return new Promise(r => chrome.storage.local.get(keys, d => r(d || {}))); }
  function setStorage(data) { return new Promise(r => chrome.storage.local.set(data, () => r(true))); }
  async function addLog(level, msg) { return new Promise(r => chrome.runtime.sendMessage({ action: 'addLog', level, message: msg }, () => r(true))); }
  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  function dataURLtoBlob(dataurl) {
    try {
      const arr = dataurl.split(',');
      const mimeMatch = arr[0].match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
      const bstr = atob(arr[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) { u8arr[n] = bstr.charCodeAt(n); }
      return new Blob([u8arr], { type: mime });
    } catch (e) { throw new Error('Invalid data URL: ' + e.message); }
  }

  async function getSpeedConfig() {
    const s = await getStorage(['speedMode', 'uploadDelay']);
    const m = s.speedMode || 'fast', ud = Number(s.uploadDelay || 3000);
    const p = {
      safe:    { dc: 500, cc: 900, bd: 250, cy: 450, nd: 700, pd: 400, cw: 120000, ud },
      fast:    { dc: 280, cc: 600, bd: 120, cy: 220, nd: 450, pd: 250, cw: 120000, ud },
      madness: { dc: 120, cc: 350, bd: 60,  cy: 150, nd: 300, pd: 150, cw: 180000, ud },
    };
    return p[m] || p.fast;
  }

  function setNativeValue(el, value) {
    try { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value); } catch (e) { el.value = value; }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('keyup', { bubbles: true }));
  }

  function isVisible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect(), s = window.getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
  }

  function inPanel(el) { try { return el && el.closest && (el.closest('#ivac-auto-panel') || el.closest('#ivac-auto-toggle')); } catch (e) { return false; } }

  function findButton(texts) {
    const all = document.querySelectorAll('button, input[type="submit"], a, [role="button"]');
    for (const t of texts) { for (const el of all) { if (inPanel(el)) continue; const txt = (el.textContent || el.value || '').trim().toLowerCase(); if (txt.includes(t.toLowerCase()) && isVisible(el)) return el; } }
    return null;
  }

  function findContinueBtn() { return findButton(['Continue Booking', 'Continue', 'Next', 'Book', 'Confirm', 'Submit', 'Proceed']); }

  function hasCalendar() { return !!document.querySelector('.calendar, [class*="calendar"], table, .datepicker'); }
  function hasFileInputs() { return document.querySelectorAll('input[type="file"]').length > 0; }
  function hasModal() {
    const sels = ['[role="dialog"]', '.modal', '.modal-content', '[class*="modal"]', '[class*="popup"]', '[class*="advisory"]', '.swal2-popup'];
    for (const s of sels) { const els = document.querySelectorAll(s); for (const el of els) { const r = el.getBoundingClientRect(); if (r.width > 100 && r.height > 100 && window.getComputedStyle(el).display !== 'none') return true; } }
    return false;
  }
  function hasCloudflare() {
    const body = (document.body.innerText || '').toLowerCase();
    return body.includes('verify you are human') || body.includes('checking your browser');
  }
  function isPaymentPage() {
    const url = window.location.href.toLowerCase();
    if (url.includes('/payment') || url.includes('/checkout') || url.includes('sslcommerz') || url.includes('bkash.com') || url.includes('nagad.com')) return true;
    if (hasCalendar() || hasFileInputs()) return false;
    const body = (document.body.innerText || '').toLowerCase();
    return (body.includes('pay now') && !body.includes('select an appointment')) || body.includes('payment gateway') || body.includes('make payment');
  }
  function isOtpPage() {
    const body = (document.body.innerText || '').toLowerCase();
    const url = window.location.href.toLowerCase();
    return body.includes('enter otp') || body.includes('verification code') || body.includes('one time password') || body.includes('otp sent') || url.includes('/otp');
  }

  function detectState() {
    const url = window.location.href.toLowerCase();
    if (url.includes('signin') || url.includes('login') || document.querySelector('input[type="password"]')) return 'login';
    if (isPaymentPage()) return 'payment';
    if (hasCloudflare()) return 'cloudflare';
    if (isOtpPage()) return 'otp';
    if (hasModal()) return 'popup';
    const body = (document.body.innerText || '').toLowerCase();
    if (body.includes('take your appointment') && !hasCalendar()) return 'welcome';
    if (hasFileInputs() && !hasCalendar()) return 'upload';
    if (hasCalendar()) return 'calendar';
    return 'unknown';
  }

  async function successAlert(msg) {
    const now = Date.now();
    if (now - lastAlertTime < 5000) return;
    lastAlertTime = now;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; g.gain.value = 0.3;
      o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.2);
    } catch (e) {}
    const flash = document.createElement('div');
    flash.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:50px;background:#059669;color:#fff;font-size:15px;font-weight:700;display:flex;align-items:center;justify-content:center;z-index:2147483647;pointer-events:none;transition:opacity 0.5s;';
    flash.textContent = '✔ ' + msg;
    document.body.appendChild(flash);
    setTimeout(() => flash.style.opacity = '0', 3000);
    setTimeout(() => flash.remove(), 4000);
  }

  async function getActiveCreds() {
    const n = (await getStorage(['activeProfile'])).activeProfile || 1;
    try {
      const res = await new Promise(r => chrome.runtime.sendMessage({ action: 'getCredentials', profile: n }, r));
      if (res && res.ok) return { email: res.email, password: res.password, n };
      const keys = ['p' + n + 'Email', 'p' + n + 'Pass', 'email', 'password'];
      const s = await getStorage(keys);
      return { email: s['p' + n + 'Email'] || (n === 1 ? s.email : ''), password: s['p' + n + 'Pass'] || (n === 1 ? s.password : ''), n };
    } catch (e) {
      const keys = ['p' + n + 'Email', 'p' + n + 'Pass', 'email', 'password'];
      const s = await getStorage(keys);
      return { email: s['p' + n + 'Email'] || (n === 1 ? s.email : ''), password: s['p' + n + 'Pass'] || (n === 1 ? s.password : ''), n };
    }
  }

  async function autoFillLogin() {
    await addLog('info', 'Filling login...');
    const creds = await getActiveCreds();
    if (!creds.email || !creds.password) { await addLog('error', 'No valid credentials for Profile ' + creds.n); return false; }

    const eSels = ['input[type="email"]','input[name="email"]','input[id*="email" i]','input[type="tel"]','input[name*="mobile" i]','input[name*="phone" i]','input[placeholder*="email" i]','input[placeholder*="mobile" i]'];
    const pSels = ['input[type="password"]','input[name="password"]','input[id*="password" i]'];
    let emailEl = null, passEl = null;
    for (const sel of eSels) { const els = document.querySelectorAll(sel); for (const el of els) { if (isVisible(el)) { emailEl = el; break; } } if (emailEl) break; }
    for (const sel of pSels) { const els = document.querySelectorAll(sel); for (const el of els) { if (isVisible(el)) { passEl = el; break; } } if (passEl) break; }
    if (!emailEl) { await addLog('error', 'Email input not found'); return false; }
    if (!passEl) { await addLog('error', 'Password input not found'); return false; }

    emailEl.focus(); setNativeValue(emailEl, creds.email);
    await sleep(200);
    passEl.focus(); setNativeValue(passEl, creds.password);
    await addLog('success', 'Login filled for Profile ' + creds.n);
    await sleep(500);
    const btn = findButton(['Sign In', 'Login', 'Log In', 'Submit']);
    if (btn) { btn.click(); await addLog('info', 'Sign In clicked'); }
    return true;
  }

  async function closeAllPopups(explicit) {
    let closed = 0;
    const closeTexts = ['×', 'x', 'X', 'Close', 'OK', 'Ok', 'Got it', 'I Agree', 'Accept', 'Done', 'Understood', 'Dismiss', 'Cancel', 'No thanks', 'Not now'];
    const all = document.querySelectorAll('button, a, [role="button"], span[onclick], div[onclick], [class*="close"], [class*="dismiss"]');
    
    for (const btn of all) {
      if (inPanel(btn)) continue;
      const r = btn.getBoundingClientRect();
      if (r.width < 5 || r.height < 5 || r.width > 300) continue;
      const text = (btn.textContent || btn.getAttribute('aria-label') || '').trim();
      const cls = (btn.className || '').toLowerCase();
      if (closeTexts.includes(text) || cls.includes('close') || cls.includes('dismiss')) {
        try { btn.click(); closed++; await sleep(200); } catch (e) {}
      }
    }

    const ivacModalSelectors = ['[class*="modal"] [class*="close"]', '[class*="popup"] [class*="close"]', '[class*="dialog"] [class*="close"]', '.modal-close', '.popup-close', '[aria-label="Close"]', '[aria-label="Dismiss"]', 'button[title="Close"]', '.swal2-close', '[class*="advisory"] button', '[class*="warning"] button'];
    for (const selector of ivacModalSelectors) {
      const closeBtns = document.querySelectorAll(selector);
      for (const btn of closeBtns) {
        if (inPanel(btn)) continue;
        const r = btn.getBoundingClientRect();
        if (r.width > 5 && r.height > 5 && isVisible(btn)) {
          try { btn.click(); closed++; await sleep(200); } catch (e) {}
        }
      }
    }

    const modals = document.querySelectorAll('[class*="modal"], [class*="popup"], [class*="dialog"], [role="dialog"]');
    for (const modal of modals) {
      if (inPanel(modal)) continue;
      const r = modal.getBoundingClientRect();
      if (r.width > 100 && r.height > 100 && isVisible(modal)) {
        const backdrop = modal.parentElement;
        if (backdrop && backdrop !== modal) {
          try { backdrop.click(); closed++; await sleep(200); } catch (e) {}
        }
      }
    }

    if (closed === 0 && hasModal()) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
      closed++; await sleep(300);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
    }

    if (closed === 0 && hasModal()) {
      const stubbornModals = document.querySelectorAll('[class*="modal"], [class*="popup"], [class*="dialog"], [role="dialog"]');
      for (const modal of stubbornModals) {
        if (inPanel(modal)) continue;
        const r = modal.getBoundingClientRect();
        if (r.width > 100 && r.height > 100) {
          try { modal.style.display = 'none'; closed++; } catch (e) {}
        }
      }
    }

    if (explicit || closed > 0) await addLog(closed > 0 ? 'success' : 'info', closed > 0 ? 'Closed ' + closed + ' popup(s)' : 'No popups found');
    return closed;
  }

  async function clickTakeAppointment() {
    const texts = ['Take Your Appointment', 'Take Appointment', 'Book Appointment', 'Book Now'];
    const all = document.querySelectorAll('button, a, [role="button"], input[type="submit"]');
    for (const t of texts) {
      for (const el of all) {
        if (inPanel(el)) continue;
        const txt = (el.textContent || el.value || '').trim();
        if (txt.toLowerCase().includes(t.toLowerCase()) && isVisible(el)) {
          el.click(); await addLog('success', 'Clicked: ' + txt); return true;
        }
      }
    }
    for (const el of all) {
      if (inPanel(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 150 && r.height > 40) {
        const bg = window.getComputedStyle(el).backgroundColor;
        if (bg.includes('249') || bg.includes('251') || bg.includes('orange')) {
          el.click(); await addLog('success', 'Clicked orange button'); return true;
        }
      }
    }
    return false;
  }

  async function waitForCloudflare() {
    if (!hasCloudflare()) return;
    updateCf('Solving...', 'bad');
    await addLog('warn', 'Cloudflare detected! Solve it manually...');
    const start = Date.now();
    while (hasCloudflare() && !shouldStop && Date.now() - start < 180000) await sleep(1000);
    updateCf('Clear', 'good');
    await addLog('success', 'Cloudflare cleared!');
  }

  async function handleConfirmation() {
    const texts = ['Confirm', 'OK', 'Ok', 'Yes', 'Continue', 'Proceed', 'Accept', 'Done', 'Submit', 'Next'];
    const all = document.querySelectorAll('button, a, [role="button"], input[type="submit"]');
    for (const t of texts) {
      for (const el of all) {
        if (inPanel(el)) continue;
        const txt = (el.textContent || el.value || '').trim();
        if (txt.toLowerCase().includes(t.toLowerCase()) && isVisible(el)) {
          const r = el.getBoundingClientRect();
          if (r.width > 40 && r.height > 20 && r.width < 500) { el.click(); await addLog('success', 'Confirmed: ' + txt); return true; }
        }
      }
    }
    return false;
  }

  async function getProfileFiles() {
    const n = (await getStorage(['activeProfile'])).activeProfile || 1;
    const keys = [];
    for (let i = 0; i < 4; i++) keys.push('p' + n + 'File' + i + 'Name', 'p' + n + 'File' + i + 'Data', 'p' + n + 'File' + i + 'Type');
    for (let i = 0; i < 4; i++) keys.push('webfileName' + i, 'webfileData' + i, 'webfileType' + i);
    const s = await getStorage(keys);
    const files = [];
    for (let i = 0; i < 4; i++) {
      const name = s['p' + n + 'File' + i + 'Name'] || s['webfileName' + i];
      const data = s['p' + n + 'File' + i + 'Data'] || s['webfileData' + i];
      const type = s['p' + n + 'File' + i + 'Type'] || s['webfileType' + i];
      files.push({ name, data, type });
    }
    return files;
  }

  async function autoUploadAllSlow() {
    const config = await getSpeedConfig();
    const files = await getProfileFiles();
    const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
    if (!inputs.length) { await addLog('error', 'No file inputs found'); return; }
    for (let i = 0; i < inputs.length && i < 4; i++) {
      const f = files[i];
      if (!f || !f.name || !f.data) continue;
      try {
        let blob;
        if (f.data.startsWith('data:')) { blob = dataURLtoBlob(f.data); } 
        else { const response = await fetch(f.data); blob = await response.blob(); }
        const file = new File([blob], f.name, { type: f.type || blob.type || 'application/pdf' });
        const dt = new DataTransfer();
        dt.items.add(file);
        inputs[i].files = dt.files;
        inputs[i].dispatchEvent(new Event('change', { bubbles: true }));
        await addLog('success', 'File ' + (i + 1) + ' attached: ' + f.name);
      } catch (e) { await addLog('error', 'File ' + (i + 1) + ' failed: ' + e.message); }
      if (i < inputs.length - 1) await sleep(config.ud);
    }
    await sleep(500);
    const btn = findButton(['Upload', 'Submit', 'Next', 'Continue', 'Save']);
    if (btn) { btn.click(); await addLog('info', 'Submit clicked'); }
  }

  async function manualUploadSingle(idx) {
    const files = await getProfileFiles();
    const f = files[idx];
    if (!f || !f.data) { await addLog('error', 'File ' + (idx + 1) + ' not saved'); return; }
    const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
    const target = inputs[idx] || inputs[inputs.length - 1];
    if (!target) { await addLog('error', 'No file input'); return; }
    try {
      let blob;
      if (f.data.startsWith('data:')) { blob = dataURLtoBlob(f.data); } 
      else { const response = await fetch(f.data); blob = await response.blob(); }
      const file = new File([blob], f.name, { type: f.type || blob.type || 'application/pdf' });
      const dt = new DataTransfer();
      dt.items.add(file);
      target.files = dt.files;
      target.dispatchEvent(new Event('change', { bubbles: true }));
      await addLog('success', 'File ' + (idx + 1) + ' attached');
    } catch (e) { await addLog('error', 'File failed: ' + e.message); }
  }

  // ===== IMPROVED DATE SCANNING (PERFECT BOOKING) =====
  function scanDates() {
    const results = [], seen = new Set();
    const calendarSelectors = ['.calendar td:not(.disabled):not(.past):not(.blocked)', '[class*="calendar"] td:not(.disabled)', '.datepicker td:not(.disabled)', 'table.calendar td.available', 'td.day:not(.disabled):not(.old):not(.new)'];
    
    for (const selector of calendarSelectors) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        const r = el.getBoundingClientRect();
        if (r.width < 20 || r.height < 20) continue;
        const text = (el.textContent || '').trim();
        if (!/^\d{1,2}$/.test(text)) continue;
        const num = parseInt(text);
        if (num < 1 || num > 31) continue;
        const key = Math.round(r.left) + '_' + Math.round(r.top);
        if (seen.has(key)) continue;
        const style = window.getComputedStyle(el);
        if (style.pointerEvents === 'none' || style.display === 'none' || parseFloat(style.opacity) < 0.5) continue;
        const isClickable = style.cursor === 'pointer' || el.tagName === 'TD' || el.tagName === 'BUTTON' || el.onclick !== null;
        if (isClickable) { seen.add(key); results.push({ element: el, text: text, priority: 1 }); }
      }
    }
    
    if (results.length === 0) {
      const all = document.querySelectorAll('div, span, td, button, a, li');
      for (const el of all) {
        const r = el.getBoundingClientRect();
        if (r.width < 20 || r.height < 20 || r.width > 80 || r.height > 80) continue;
        const text = (el.textContent || '').trim();
        if (!/^\d{1,2}$/.test(text)) continue;
        const num = parseInt(text);
        if (num < 1 || num > 31) continue;
        const key = Math.round(r.left) + '_' + Math.round(r.top);
        if (seen.has(key)) continue;
        const style = window.getComputedStyle(el);
        if (style.pointerEvents === 'none' || style.display === 'none' || parseFloat(style.opacity) < 0.5) continue;
        
        let disabled = false, parent = el;
        for (let i = 0; i < 3 && parent; i++) {
          const cls = (parent.className || '').toLowerCase();
          if (cls.includes('disabled') || cls.includes('past') || cls.includes('blocked')) { disabled = true; break; }
          parent = parent.parentElement;
        }
        if (disabled) continue;
        
        let inCalendar = false, calParent = el.parentElement;
        for (let i = 0; i < 5 && calParent; i++) {
          const cls = (calParent.className || '').toLowerCase();
          if (cls.includes('calendar') || cls.includes('month') || cls.includes('date') || calParent.tagName === 'TABLE') { inCalendar = true; break; }
          calParent = calParent.parentElement;
        }
        
        const clickable = style.cursor === 'pointer' || el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'TD';
        if ((clickable || inCalendar) && inCalendar) { seen.add(key); results.push({ element: el, text: text, priority: 2 }); }
      }
    }
    
    results.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return parseInt(a.text) - parseInt(b.text);
    });
    const byText = new Set();
    return results.filter(r => { if (byText.has(r.text)) return false; byText.add(r.text); return true; });
  }

  // ===== IMPROVED BOOKING LOOP WITH SMART RETRY =====
  async function bookingLoop() {
    if (isRunning) return;
    isRunning = true;
    shouldStop = false;
    updatePanelStatus('Hunting');
    setButtonsRunning(true);
    
    const config = await getSpeedConfig();
    const prefS = await getStorage(['preferredDate', 'monthSweep']);
    const preferred = prefS.preferredDate ? parseInt(prefS.preferredDate) : null;
    const monthSweep = prefS.monthSweep || false;
    
    let cycle = 0;
    let noDatesCount = 0;
    const MAX_NO_DATES_CYCLES = 10;

    await addLog('info', '=== DATE HUNT STARTED ===');
    if (preferred) await addLog('info', 'Preferred date: ' + preferred);

    while (!shouldStop) {
      cycle++;
      attemptCount = cycle;
      updateAttemptCount();

      if (isPaymentPage()) { await addLog('success', '=== BOOKING SUCCESSFUL ==='); await successAlert('Slot booked!'); break; }
      if (isOtpPage()) {
        await addLog('warn', 'OTP page — type OTP manually. Waiting...');
        await successAlert('OTP needed! Type the code.');
        while (isOtpPage() && !shouldStop) await sleep(2000);
        if (shouldStop) break;
        await addLog('info', 'OTP cleared — resuming');
        continue;
      }
      if (hasModal()) await closeAllPopups(false);
      if (hasCloudflare()) { await waitForCloudflare(); continue; }

      let dates = scanDates();
      
      if (dates.length === 0) {
        noDatesCount++;
        await addLog('warn', 'No dates found (attempt ' + noDatesCount + '/' + MAX_NO_DATES_CYCLES + ')');
        if (monthSweep && noDatesCount >= MAX_NO_DATES_CYCLES) {
          await addLog('info', 'Trying to navigate to next month...');
          const nextBtn = findButton(['Next', 'Next Month', '→', '›', '>']);
          if (nextBtn) { nextBtn.click(); await sleep(1500); noDatesCount = 0; continue; }
        }
        await sleep(config.nd);
        continue;
      }
      
      noDatesCount = 0;

      if (preferred) {
        const idx = dates.findIndex(d => parseInt(d.text) === preferred);
        if (idx > 0) {
          const p = dates.splice(idx, 1)[0];
          dates.unshift(p);
          await addLog('info', 'Preferred date ' + preferred + ' moved to front');
        }
      }

      await addLog('info', 'Cycle ' + cycle + ' | ' + dates.length + ' dates: ' + dates.map(d => d.text).join(', '));

      for (let i = 0; i < dates.length && !shouldStop; i++) {
        const d = dates[i];
        await addLog('info', '>>> [' + cycle + '.' + (i + 1) + '] Trying date ' + d.text);
        try { d.element.click(); await sleep(config.dc); } catch (e) { await addLog('error', 'Failed to click date ' + d.text); continue; }

        const btn = findContinueBtn();
        if (btn) {
          try { btn.click(); await addLog('success', 'Continue clicked for date ' + d.text); } catch (e) { await addLog('error', 'Failed to click continue'); }
        }
        await sleep(config.cc);
        await handleConfirmation();

        if (isPaymentPage()) { await addLog('success', '=== BOOKED DATE ' + d.text + ' ==='); await successAlert('Slot booked on ' + d.text + '!'); shouldStop = true; break; }
        if (hasFileInputs() && !hasCalendar()) {
          await addLog('info', 'Upload page reached');
          await autoUploadAllSlow();
          await sleep(3000);
          await handleConfirmation();
          if (isPaymentPage()) { shouldStop = true; break; }
        }
        await sleep(config.bd);
      }
      await sleep(config.cy);
    }

    isRunning = false;
    setButtonsRunning(false);
    updatePanelStatus(shouldStop ? (isPaymentPage() ? 'Booked!' : 'Stopped') : 'Done');
    await setStorage({ journeyActive: false });
  }

  async function proceedToPayment() {
    await handleConfirmation();
    const btn = findContinueBtn() || findButton(['Payment', 'Pay', 'Next', 'Proceed', 'Checkout']);
    if (btn) { btn.click(); await addLog('success', 'Payment clicked'); }
  }

  async function runPaymentFlow() {
    const cfg = await getStorage(['payMethod', 'payAccount']);
    const method = cfg.payMethod || 'auto';
    const account = cfg.payAccount || '';
    if (method !== 'auto') {
      const radios = document.querySelectorAll('input[type="radio"]');
      const keywords = { bkash: ['bkash'], nagad: ['nagad'], rocket: ['rocket'], card: ['visa', 'mastercard'] };
      const kw = keywords[method] || [method];
      for (const r of radios) {
        const label = ((r.value || '') + ' ' + (r.labels?.[0]?.textContent || '')).toLowerCase();
        if (kw.some(k => label.includes(k))) { r.click(); break; }
      }
    }
    if (account) {
      const accEl = document.querySelector('input[name*="account" i], input[placeholder*="mobile" i], input[type="tel"]');
      if (accEl) setNativeValue(accEl, account);
    }
    const payBtn = findButton(['Pay Now', 'Make Payment', 'Proceed', 'Continue', 'Pay']);
    if (payBtn) payBtn.click();
  }

  function updatePanelStatus(t) { const el = document.getElementById('panelStatus'); if (el) el.textContent = t; }
  function updateAttemptCount() { const el = document.getElementById('attemptCount'); if (el) el.textContent = attemptCount; }
  function updateCf(t, c) { const el = document.getElementById('cfStatus'); if (el) { el.textContent = t; el.className = c === 'good' ? 'status-good' : c === 'bad' ? 'status-bad' : 'status-warn'; } }
  function setButtonsRunning(r) {
    const s = document.getElementById('btnStart'), p = document.getElementById('btnStop');
    if (s) s.style.display = r ? 'none' : 'flex';
    if (p) p.style.display = r ? 'flex' : 'none';
  }
  async function switchProfile(n) { await setStorage({ activeProfile: n }); const el = document.getElementById('activeProfileLabel'); if (el) el.textContent = 'Profile ' + n; await addLog('info', 'Switched to Profile ' + n); }

  function setupOtpConsole() {
    const boxes = Array.from(document.querySelectorAll('#otpBoxes input'));
    const paste = document.getElementById('otpPaste');
    if (!boxes.length || !paste) return;
    boxes.forEach((box, i) => {
      box.addEventListener('input', () => { box.value = box.value.replace(/\D/g, '').slice(0, 1); if (box.value && i < boxes.length - 1) boxes[i + 1].focus(); });
      box.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !box.value && i > 0) boxes[i - 1].focus(); });
      box.addEventListener('paste', (e) => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, ''); boxes.forEach((b, j) => b.value = t[j] || ''); paste.value = t; });
    });
    paste.addEventListener('input', () => { const t = paste.value.replace(/\D/g, ''); boxes.forEach((b, i) => b.value = t[i] || ''); });
  }
  function convertAndFillOtp() {
    const paste = document.getElementById('otpPaste');
    if (!paste) return;
    const words = { zero:'0', one:'1', two:'2', three:'3', four:'4', five:'5', six:'6', seven:'7', eight:'8', nine:'9' };
    const converted = paste.value.replace(/[a-zA-Z]+/g, w => words[w.toLowerCase()] || '').replace(/\D/g, '');
    paste.value = converted;
    const boxes = Array.from(document.querySelectorAll('#otpBoxes input'));
    boxes.forEach((b, i) => b.value = converted[i] || '');
  }
  function fillOtpOnPage() {
    const boxes = Array.from(document.querySelectorAll('#otpBoxes input'));
    const code = boxes.map(b => b.value).join('');
    if (code.length < 4) { addLog('warn', 'OTP incomplete'); return; }
    const sels = ['input[autocomplete="one-time-code"]','input[name*="otp" i]','input[id*="otp" i]','input[placeholder*="otp" i]','input[maxlength="6"]','input[maxlength="4"]'];
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (el && isVisible(el)) { el.focus(); setNativeValue(el, code); addLog('success', 'OTP filled on page'); const btn = findButton(['Verify', 'Submit', 'Confirm']); if (btn) btn.click(); return; }
    }
    addLog('error', 'No OTP input found on page');
  }

  async function startFullAutomation() {
    shouldStop = false;
    await setStorage({ journeyActive: true });
    setButtonsRunning(true);
    updatePanelStatus('Running');
    await addLog('info', '=== FULL JOURNEY STARTED ===');
    runJourneyTick();
  }

  async function stopAutomation() {
    shouldStop = true; isRunning = false;
    await setStorage({ journeyActive: false });
    setButtonsRunning(false);
    updatePanelStatus('Stopped');
    await addLog('warn', 'Stopped');
  }

  async function runJourneyTick() {
    if (shouldStop || isRunning) return;
    const s = await getStorage(['journeyActive']);
    if (!s.journeyActive) return;

    const state = detectState();
    switch (state) {
      case 'login': isRunning = true; await autoFillLogin(); setTimeout(() => { isRunning = false; }, 8000); break;
      case 'cloudflare': await waitForCloudflare(); break;
      case 'popup': await closeAllPopups(false); break;
      case 'otp': await addLog('warn', 'OTP needed — type manually then it auto-resumes'); await successAlert('Type OTP from your phone!'); break;
      case 'welcome': isRunning = true; await clickTakeAppointment(); await sleep(3000); await closeAllPopups(false); isRunning = false; break;
      case 'calendar': await bookingLoop(); break;
      case 'upload': isRunning = true; await autoUploadAllSlow(); await sleep(3000); await handleConfirmation(); isRunning = false; break;
      case 'payment': await addLog('success', 'Payment page reached!'); await runPaymentFlow(); await setStorage({ journeyActive: false }); updatePanelStatus('Done'); break;
    }
  }

  async function autoResumeJourney() {
    const s = await getStorage(['journeyActive', 'autoLoginPending']);
    if (s.journeyActive) { setButtonsRunning(true); updatePanelStatus('Resumed'); }
    if (s.autoLoginPending) {
      await setStorage({ autoLoginPending: false });
      await sleep(1500);
      await autoFillLogin();
    }
  }

  function setupKillSwitch() {
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'X' || e.key === 'x')) { e.preventDefault(); stopAutomation(); addLog('warn', 'KILL SWITCH (Ctrl+Shift+X)'); }
    }, true);
  }

  function createPanel() {
    if (document.getElementById('ivac-auto-panel')) return;
    toggleBtn = document.createElement('button');
    toggleBtn.id = 'ivac-auto-toggle';
    toggleBtn.innerHTML = '🤖';
    toggleBtn.onclick = () => { panel.classList.toggle('collapsed'); toggleBtn.classList.toggle('hidden'); };
    document.body.appendChild(toggleBtn);

    panel = document.createElement('div');
    panel.id = 'ivac-auto-panel';
    panel.innerHTML = `
      <div class="panel-header"><h3>🤖 Madness Black Muiza</h3><span class="panel-badge" id="panelStatus">Idle</span><button class="panel-close">&times;</button></div>
      <div class="panel-body">
        <div class="panel-section">
          <div class="section-label">Journey</div>
          <div class="status-row"><span>Page</span><span id="pageStatus" class="status-warn">—</span></div>
          <div class="status-row"><span>Attempts</span><span id="attemptCount">0</span></div>
          <div class="status-row"><span>Cloudflare</span><span id="cfStatus" class="status-warn">Clear</span></div>
        </div>
        <div class="panel-section">
          <div class="section-label">Control</div>
          <button class="btn btn-start" id="btnStart">▶ Run Full Journey</button>
          <button class="btn btn-stop" id="btnStop" style="margin-top:6px;display:none;">⏹ Stop</button>
        </div>
        <div class="panel-section">
          <div class="section-label">Actions</div>
          <button class="btn btn-fill" id="btnFillCreds">🔐 Auto Fill Login</button>
          <button class="btn btn-fill" id="btnClosePopups" style="margin-top:6px;">🚫 Close Popups</button>
          <button class="btn btn-fill" id="btnTakeAppt" style="margin-top:6px;">🏦 Take Appointment</button>
          <button class="btn btn-fill" id="btnFindSlots" style="margin-top:6px;">📅 Hunt Dates (Loop)</button>
          <button class="btn btn-fill" id="btnUploadAuto" style="margin-top:6px;">📄 Upload All Files</button>
          <button class="btn btn-fill" id="btnUpload1" style="margin-top:6px;">📎 Manual File 1</button>
          <button class="btn btn-fill" id="btnUpload2" style="margin-top:6px;">📎 Manual File 2</button>
          <button class="btn btn-fill" id="btnPayment" style="margin-top:6px;">💳 Payment</button>
        </div>
        <div class="panel-section">
          <div class="section-label">Profile</div>
          <div class="status-row"><span>Active</span><span id="activeProfileLabel">Profile 1</span></div>
          <button class="btn btn-fill" id="btnProfile1" style="margin-top:6px;">Profile 1</button>
          <button class="btn btn-fill" id="btnProfile2" style="margin-top:6px;">Profile 2</button>
          <button class="btn btn-fill" id="btnProfile3" style="margin-top:6px;">Profile 3</button>
        </div>
        <div class="panel-section">
          <div class="section-label">OTP Console</div>
          <div class="otp-boxes" id="otpBoxes"><input maxlength="1" inputmode="numeric"><input maxlength="1" inputmode="numeric"><input maxlength="1" inputmode="numeric"><input maxlength="1" inputmode="numeric"><input maxlength="1" inputmode="numeric"><input maxlength="1" inputmode="numeric"></div>
          <input class="otp-paste" id="otpPaste" placeholder="Paste OTP">
          <div class="otp-actions"><button class="btn btn-fill" id="btnOtpConvert">Convert</button><button class="btn btn-fill" id="btnOtpFill">Fill on page</button></div>
        </div>
        <div class="panel-section">
          <div class="section-label">Live Logs</div>
          <div class="log-list" id="logList"><div class="log-item">Ready...</div></div>
        </div>
      </div>`;
    document.body.appendChild(panel);

    panel.querySelector('.panel-close').onclick = () => { panel.classList.add('collapsed'); toggleBtn.classList.remove('hidden'); };
    document.getElementById('btnStart').onclick = startFullAutomation;
    document.getElementById('btnStop').onclick = stopAutomation;
    document.getElementById('btnFillCreds').onclick = autoFillLogin;
    document.getElementById('btnClosePopups').onclick = () => closeAllPopups(true);
    document.getElementById('btnTakeAppt').onclick = clickTakeAppointment;
    document.getElementById('btnFindSlots').onclick = () => bookingLoop();
    document.getElementById('btnUploadAuto').onclick = autoUploadAllSlow;
    document.getElementById('btnUpload1').onclick = () => manualUploadSingle(0);
    document.getElementById('btnUpload2').onclick = () => manualUploadSingle(1);
    document.getElementById('btnPayment').onclick = proceedToPayment;
    document.getElementById('btnProfile1').onclick = () => switchProfile(1);
    document.getElementById('btnProfile2').onclick = () => switchProfile(2);
    document.getElementById('btnProfile3').onclick = () => switchProfile(3);
    document.getElementById('btnOtpConvert').onclick = convertAndFillOtp;
    document.getElementById('btnOtpFill').onclick = fillOtpOnPage;

    setupOtpConsole();
    setupKillSwitch();
    autoResumeJourney();

    const ps = document.getElementById('pageStatus');
    if (ps) ps.textContent = detectState();

    setInterval(async () => {
      const list = document.getElementById('logList');
      if (!list) return;
      const result = await getStorage(['logs']);
      const logs = result.logs || [];
      list.innerHTML = logs.slice(0, 25).map(l => {
        const cls = l.level === 'success' ? 'log-success' : l.level === 'error' ? 'log-error' : l.level === 'warn' ? 'log-warn' : '';
        return '<div class="log-item ' + cls + '">[' + l.time + '] ' + l.message + '</div>';
      }).join('');
      const ps2 = document.getElementById('pageStatus');
      if (ps2) ps2.textContent = detectState();
    }, 1500);

    setInterval(runJourneyTick, 1500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', createPanel);
  else createPanel();

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'togglePanel') { panel.classList.toggle('collapsed'); toggleBtn.classList.toggle('hidden'); }
    if (request.action === 'startFullAuto') startFullAutomation();
    if (request.action === 'stop') stopAutomation();
    sendResponse({ ok: true });
  });
})();