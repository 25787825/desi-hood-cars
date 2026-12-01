/**
 * Desi Hood Cars — Dealer Password Registration, JWT Login, & Reset Recovery Engine
 */

const DEALER_JWT_KEY = 'dhc_dealer_jwt_v1';
const DEALER_SESSION_KEY = 'dhc_dealer_session_v1';
const DEALER_LOCAL_RESET_KEY = 'dhc_dealer_local_resets_v1';

let dealerAuthState = {
  token: '',
  dealer: null,
  activeResetToken: '',
  activeResetEmail: ''
};

function validateDealerPasswordRules(password = '', confirmPassword = '') {
  const pwd = String(password || '');
  const confirm = String(confirmPassword || '');
  if (pwd.length < 8) {
    return { ok: false, message: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(pwd)) {
    return { ok: false, message: 'Password must include at least one uppercase letter (A-Z).' };
  }
  if (!/\d/.test(pwd)) {
    return { ok: false, message: 'Password must include at least one number (0-9).' };
  }
  if (pwd !== confirm) {
    return { ok: false, message: 'Password and Confirm Password do not match.' };
  }
  return { ok: true };
}

function updateDealerPasswordStrengthUI(pwdId, confirmId, feedbackId) {
  const pwd = document.getElementById(pwdId)?.value || '';
  const confirm = document.getElementById(confirmId)?.value || '';
  const el = document.getElementById(feedbackId);
  if (!el) return;

  const hasLen = pwd.length >= 8;
  const hasUpper = /[A-Z]/.test(pwd);
  const hasNum = /\d/.test(pwd);
  const matches = Boolean(pwd) && pwd === confirm;

  const item = (ok, label) => `<span class="${ok ? 'text-emerald-400 font-bold' : 'text-slate-400'}">${ok ? '✓' : '•'} ${label}</span>`;
  el.innerHTML = [
    item(hasLen, '8+ characters'),
    item(hasUpper, '1+ uppercase (A-Z)'),
    item(hasNum, '1+ number (0-9)'),
    item(matches, 'Passwords match')
  ].join('');
}

function setAuthFeedbackBox(boxId, type, msg) {
  const box = document.getElementById(boxId);
  if (!box) return;
  if (!msg) {
    box.className = 'hidden mt-4 p-3.5 rounded-xl border text-xs font-semibold leading-relaxed';
    box.textContent = '';
    return;
  }
  const palette = type === 'success'
    ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
    : type === 'info'
      ? 'bg-amber-950/50 border-amber-500/40 text-amber-200'
      : 'bg-rose-950/70 border-rose-500/50 text-rose-200';
  box.className = `mt-4 p-3.5 rounded-xl border text-xs font-semibold leading-relaxed ${palette}`;
  box.textContent = msg;
}

function decodeJwtPayloadUnsafe(token = '') {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    return JSON.parse(atob(b64 + pad));
  } catch {
    return null;
  }
}

function loadDealerAuthSession() {
  try {
    const token = localStorage.getItem(DEALER_JWT_KEY) || '';
    const rawSession = localStorage.getItem(DEALER_SESSION_KEY);
    const dealer = rawSession ? JSON.parse(rawSession) : null;
    const claims = token ? decodeJwtPayloadUnsafe(token) : null;
    const nowSec = Math.floor(Date.now() / 1000);

    if (token && dealer && claims && claims.role === 'dealer' && claims.exp && claims.exp > nowSec) {
      const liveMatch = (appState?.dealers || []).find(d => d.id === dealer.id || (d.email && d.email.toLowerCase() === String(dealer.email || '').toLowerCase()));
      if (liveMatch && liveMatch.banned) {
        clearDealerAuthSession();
        return null;
      }
      dealerAuthState.token = token;
      dealerAuthState.dealer = liveMatch || dealer;
      try {
        localStorage.setItem('dealer_id', dealerAuthState.dealer.id);
        if (dealerAuthState.dealer.email) {
          localStorage.setItem('dealer_email', dealerAuthState.dealer.email);
        }
      } catch {}
      if (liveMatch && typeof appState !== 'undefined') {
        appState.activeDealerId = liveMatch.id;
      }
      return dealerAuthState.dealer;
    }
  } catch {
    // ignore storage errors
  }
  dealerAuthState.token = '';
  dealerAuthState.dealer = null;
  try {
    localStorage.removeItem('dealer_id');
    localStorage.removeItem('dealer_email');
  } catch {}
  return null;
}

function saveDealerAuthSession(token, dealer) {
  dealerAuthState.token = token || '';
  dealerAuthState.dealer = dealer || null;
  try {
    if (token && dealer) {
      localStorage.setItem(DEALER_JWT_KEY, token);
      localStorage.setItem(DEALER_SESSION_KEY, JSON.stringify(dealer));
      localStorage.setItem('dealer_id', dealer.id);
      localStorage.setItem('dealer_email', dealer.email || '');
    } else {
      localStorage.removeItem(DEALER_JWT_KEY);
      localStorage.removeItem(DEALER_SESSION_KEY);
      localStorage.removeItem('dealer_id');
      localStorage.removeItem('dealer_email');
    }
  } catch {
    // ignore quota error
  }
  updateDealerPortalAuthNav();
}

function clearDealerAuthSession() {
  saveDealerAuthSession('', null);
}

function getCurrentLoggedInDealerId() {
  if (isDealerSessionAuthenticated() && dealerAuthState.dealer?.id) {
    return dealerAuthState.dealer.id;
  }
  if (typeof appState !== 'undefined' && appState.isOwnerAuthenticated) {
    const dealers = Array.isArray(appState.dealers) ? appState.dealers : [];
    const current = dealers.find(d => d.id === appState.activeDealerId && !d.banned);
    if (current) return current.id;
    const firstActive = dealers.find(d => !d.banned) || dealers[0];
    if (firstActive?.id) {
      appState.activeDealerId = firstActive.id;
      return firstActive.id;
    }
  }
  return null;
}

function isDealerSessionAuthenticated() {
  if (dealerAuthState.token && dealerAuthState.dealer) {
    const claims = decodeJwtPayloadUnsafe(dealerAuthState.token);
    if (claims && claims.exp && claims.exp > Math.floor(Date.now() / 1000)) {
      return !dealerAuthState.dealer.banned;
    }
    clearDealerAuthSession();
  }
  return Boolean(loadDealerAuthSession());
}

function isDealerPortalAccessAllowed() {
  return Boolean((typeof appState !== 'undefined' && appState.isOwnerAuthenticated) || isDealerSessionAuthenticated());
}

function updateDealerPortalAuthNav() {
  const allowed = isDealerPortalAccessAllowed();
  const switcher = document.getElementById('dealer-switcher-wrapper');
  if (switcher && typeof appState !== 'undefined') {
    const showSwitcher = Boolean(appState.isOwnerAuthenticated && appState.currentView === 'dealer-portal');
    switcher.classList.toggle('hidden', !showSwitcher);
  }

  const navAddBtn = document.getElementById('nav-btn-list-car');
  if (navAddBtn) {
    navAddBtn.disabled = !allowed;
    navAddBtn.title = allowed ? 'Add a new car listing' : 'Please login as a dealer to add a car';
    navAddBtn.classList.toggle('opacity-60', !allowed);
    navAddBtn.classList.toggle('cursor-not-allowed', !allowed);
    const labelSpan = navAddBtn.querySelector('span');
    if (labelSpan) labelSpan.textContent = allowed ? 'List a Car' : 'Please login';
  }

  const portalAddBtn = document.getElementById('portal-add-car-btn');
  if (portalAddBtn) {
    portalAddBtn.disabled = !allowed;
    portalAddBtn.title = allowed ? 'Add Vehicle Listing' : 'Please login';
    const labelSpan = portalAddBtn.querySelector('span');
    if (labelSpan) labelSpan.textContent = allowed ? 'Add Vehicle Listing' : 'Please login';
  }

  const portalOldBtn = document.getElementById('portal-add-old-car-btn');
  if (portalOldBtn) {
    portalOldBtn.disabled = !allowed;
    portalOldBtn.title = allowed ? 'List Old Car' : 'Please login';
  }
}

// Offline WebCrypto PBKDF2 fallback when /api/dealer-auth is unavailable (e.g. local static server.ps1)
async function pbkdf2HashFallback(password, saltHex = '') {
  const enc = new TextEncoder();
  const saltBytes = saltHex
    ? new Uint8Array(saltHex.match(/.{1,2}/g).map(b => parseInt(b, 16)))
    : crypto.getRandomValues(new Uint8Array(16));
  const usedSaltHex = Array.from(saltBytes).map(b => b.toString(16).padStart(2, '0')).join('');
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' }, keyMat, 256);
  const hashHex = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
  return `pbkdf2$${usedSaltHex}$${hashHex}`;
}

async function verifyPbkdf2Fallback(password, storedHash = '') {
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
  const candidate = await pbkdf2HashFallback(password, parts[1]);
  return candidate === storedHash;
}

function createLocalFallbackJwt(payload, ttlSec) {
  const now = Math.floor(Date.now() / 1000);
  const h = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b = btoa(JSON.stringify({ ...payload, iat: now, exp: now + ttlSec })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${h}.${b}.local_${now.toString(36)}`;
}

async function callDealerAuthApi(payload) {
  try {
    const res = await fetch('/api/dealer-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        ...payload,
        localDealers: (appState?.dealers || []).map(d => ({
          id: d.id,
          name: d.name,
          owner: d.owner || '',
          email: d.email || '',
          phone: d.phone || '',
          whatsapp: d.whatsapp || '',
          location: d.location || '',
          country: d.country || 'US',
          avatar: d.avatar || '',
          verified: d.verified !== false,
          banned: Boolean(d.banned),
          banReason: d.banReason || '',
          passwordHash: d.passwordHash || ''
        })),
        localRequests: (appState?.dealerRequests || []).map(r => ({
          id: r.id,
          name: r.name,
          email: r.email || '',
          status: r.status || 'pending',
          reviewNote: r.reviewNote || '',
          passwordHash: r.passwordHash || ''
        }))
      })
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { networkFallback: true, status: res.status };
    }
    const data = await res.json();
    return { ...data, status: res.status };
  } catch {
    return { networkFallback: true };
  }
}

async function registerDealerCredentialsOnBackend(details) {
  const res = await callDealerAuthApi({ action: 'register', ...details });
  if (!res.networkFallback) return res;

  // Local static fallback
  const policy = validateDealerPasswordRules(details.password, details.confirmPassword);
  if (!policy.ok) return { ok: false, message: policy.message };
  const emailLower = String(details.email || '').trim().toLowerCase();
  if ((appState.dealers || []).some(d => (d.email || '').toLowerCase() === emailLower && d.passwordHash)) {
    return { ok: false, message: 'A registered dealer account already exists with this email.' };
  }
  const passwordHash = await pbkdf2HashFallback(details.password);
  return { ok: true, passwordHash, message: 'Dealer password validated and hashed locally.' };
}

async function handleDealerLogin(e) {
  e.preventDefault();
  setAuthFeedbackBox('dealer-login-feedback', '', '');
  const email = (document.getElementById('dealer-login-email')?.value || '').trim().toLowerCase();
  const password = document.getElementById('dealer-login-password')?.value || '';
  const btn = document.getElementById('dealer-login-submit-btn');

  if (!email || !password) {
    setAuthFeedbackBox('dealer-login-feedback', 'error', 'Please enter both your registered email address and password.');
    return;
  }

  if (btn) btn.disabled = true;
  try {
    let res = await callDealerAuthApi({ action: 'login', email, password });

    if (res.networkFallback) {
      const dealer = (appState.dealers || []).find(d => (d.email || '').toLowerCase() === email);
      if (!dealer) {
        const req = (appState.dealerRequests || []).find(r => (r.email || '').toLowerCase() === email);
        res = req && req.status === 'pending'
          ? { ok: false, message: `Application for "${req.name}" is pending Owner approval.` }
          : { ok: false, message: 'Invalid email or password.' };
      } else if (dealer.banned) {
        res = { ok: false, message: `Dealership suspended: ${dealer.banReason || 'Contact Admin.'}` };
      } else if (!dealer.passwordHash) {
        res = { ok: false, message: 'No password has been set for this dealership yet. Click "Forgot Password?" below to set your password.' };
      } else {
        const valid = await verifyPbkdf2Fallback(password, dealer.passwordHash);
        if (!valid) {
          res = { ok: false, message: 'Invalid email or password.' };
        } else {
          res = {
            ok: true,
            token: createLocalFallbackJwt({ sub: dealer.id, email, name: dealer.name, role: 'dealer' }, 86400),
            dealer
          };
        }
      }
    }

    if (!res.ok) {
      setAuthFeedbackBox('dealer-login-feedback', 'error', res.message || 'Invalid email or password.');
      showToast('Login Failed', res.message || 'Invalid email or password.', 'error');
      return;
    }

    const matchedDealer = (appState.dealers || []).find(d => d.id === res.dealer.id || (d.email || '').toLowerCase() === email) || res.dealer;
    if (!(appState.dealers || []).some(d => d.id === matchedDealer.id)) {
      appState.dealers.unshift(matchedDealer);
    }
    appState.activeDealerId = matchedDealer.id;
    appState.currentRole = 'dealer';
    appState.dealerPortalLoadedForId = null;
    saveDealerAuthSession(res.token, matchedDealer);
    saveAllState();

    document.getElementById('dealer-login-form')?.reset();
    setAuthFeedbackBox('dealer-login-feedback', 'success', `Signed in as ${matchedDealer.name}. Loading Dealer Portal...`);
    renderDealerPortal();
    if (typeof refreshDealerDashboardCars === 'function') {
      refreshDealerDashboardCars(matchedDealer.id, true);
    }
    showToast('Dealer Signed In!', `Welcome back to ${matchedDealer.name} Portal.`, 'success');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function logoutDealerPortal() {
  clearDealerAuthSession();
  if (typeof appState !== 'undefined') {
    appState.dealerPortalCars = [];
    appState.dealerPortalLoadedForId = null;
    if (!appState.isOwnerAuthenticated) {
      appState.activeDealerId = null;
    }
  }
  setAuthFeedbackBox('dealer-login-feedback', 'info', 'You have securely logged out. Sign in again to access your Dealer Portal.');
  renderDealerPortal();
  showToast('Dealer Logged Out', 'Dealer Portal is now locked.', 'info');
}

function initForgotPasswordView() {
  setAuthFeedbackBox('dealer-forgot-feedback', '', '');
  const linkBox = document.getElementById('dealer-forgot-dev-link-box');
  if (linkBox) linkBox.classList.add('hidden');
  const loginEmail = (document.getElementById('dealer-login-email')?.value || '').trim();
  const forgotInput = document.getElementById('dealer-forgot-email');
  if (forgotInput && loginEmail && !forgotInput.value) {
    forgotInput.value = loginEmail;
  }
}

async function handleDealerForgotPassword(e) {
  e.preventDefault();
  setAuthFeedbackBox('dealer-forgot-feedback', '', '');
  const linkBox = document.getElementById('dealer-forgot-dev-link-box');
  if (linkBox) linkBox.classList.add('hidden');

  const email = (document.getElementById('dealer-forgot-email')?.value || '').trim().toLowerCase();
  const btn = document.getElementById('dealer-forgot-submit-btn');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setAuthFeedbackBox('dealer-forgot-feedback', 'error', 'Please enter a valid registered dealer email address.');
    return;
  }

  if (btn) btn.disabled = true;
  try {
    let res = await callDealerAuthApi({
      action: 'forgot-password',
      email,
      origin: window.location.origin
    });

    if (res.networkFallback) {
      const dealer = (appState.dealers || []).find(d => (d.email || '').toLowerCase() === email);
      const pending = !dealer ? (appState.dealerRequests || []).find(r => (r.email || '').toLowerCase() === email) : null;
      const target = dealer || pending;
      if (!target) {
        res = { ok: false, message: 'No registered dealer account found for that email address.' };
      } else {
        const localToken = createLocalFallbackJwt({ purpose: 'dealer_reset', sub: target.id, email }, 3600);
        try {
          const store = JSON.parse(localStorage.getItem(DEALER_LOCAL_RESET_KEY) || '{}');
          store[localToken] = { email, exp: Date.now() + 3600 * 1000, used: false };
          localStorage.setItem(DEALER_LOCAL_RESET_KEY, JSON.stringify(store));
        } catch {}
        const resetUrl = `${window.location.origin}/reset-password?token=${encodeURIComponent(localToken)}&email=${encodeURIComponent(email)}`;
        res = {
          ok: true,
          emailSent: false,
          resetUrl,
          message: 'Password reset link generated (valid for 1 hour). Logged to console for testing.'
        };
      }
    }

    if (!res.ok) {
      setAuthFeedbackBox('dealer-forgot-feedback', 'error', res.message || 'Could not generate password reset link.');
      showToast('Account Not Found', res.message || 'Check your dealer email address.', 'error');
      return;
    }

    setAuthFeedbackBox('dealer-forgot-feedback', 'success', res.message || `Password reset link sent to ${email}.`);
    showToast('Reset Link Ready', `Password reset link issued for ${email} (valid 1 hour).`, 'success');

    if (res.resetUrl) {
      console.log('[DEALER PASSWORD RESET URL]:', res.resetUrl);
      const urlText = document.getElementById('dealer-forgot-dev-url-text');
      const openBtn = document.getElementById('dealer-forgot-open-reset-btn');
      if (urlText) urlText.textContent = res.resetUrl;
      if (openBtn) {
        openBtn.onclick = () => {
          const parsed = new URL(res.resetUrl);
          openDealerResetPasswordView(parsed.searchParams.get('token'), parsed.searchParams.get('email'));
        };
      }
      if (linkBox) linkBox.classList.remove('hidden');
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function openDealerResetPasswordView(tokenParam = '', emailParam = '') {
  const token = String(tokenParam || dealerAuthState.activeResetToken || '').trim();
  dealerAuthState.activeResetToken = token;
  dealerAuthState.activeResetEmail = String(emailParam || '').trim().toLowerCase();

  switchView('dealer-reset-password', { skipHistory: true });
  setAuthFeedbackBox('dealer-reset-feedback', '', '');

  const form = document.getElementById('dealer-reset-form');
  const errBox = document.getElementById('dealer-reset-token-error');
  const errMsg = document.getElementById('dealer-reset-token-error-msg');
  const emailDisplay = document.getElementById('dealer-reset-email-display');
  const tokenInput = document.getElementById('dealer-reset-token-input');

  if (form) form.classList.add('hidden');
  if (errBox) errBox.classList.add('hidden');
  if (tokenInput) tokenInput.value = token;

  if (!token) {
    if (emailDisplay) emailDisplay.textContent = 'Missing password reset token.';
    if (errMsg) errMsg.textContent = 'Password reset link is missing or malformed. Please request a new reset link.';
    if (errBox) errBox.classList.remove('hidden');
    return;
  }

  let check = await callDealerAuthApi({ action: 'validate-reset-token', token });
  if (check.networkFallback) {
    const claims = decodeJwtPayloadUnsafe(token);
    let localValid = Boolean(claims && claims.purpose === 'dealer_reset' && claims.exp && claims.exp > Math.floor(Date.now() / 1000));
    try {
      const store = JSON.parse(localStorage.getItem(DEALER_LOCAL_RESET_KEY) || '{}');
      if (store[token]?.used) localValid = false;
    } catch {}
    check = localValid
      ? { ok: true, email: claims.email }
      : { ok: false, message: 'This password reset link is invalid, expired, or has already been used.' };
  }

  if (!check.ok) {
    if (emailDisplay) emailDisplay.textContent = 'Reset Link Invalid or Expired';
    if (errMsg) errMsg.textContent = check.message || 'This password reset link is invalid or has expired.';
    if (errBox) errBox.classList.remove('hidden');
    return;
  }

  dealerAuthState.activeResetEmail = check.email || dealerAuthState.activeResetEmail;
  if (emailDisplay) emailDisplay.textContent = `Setting new password for ${dealerAuthState.activeResetEmail}`;
  if (form) form.classList.remove('hidden');
  updateDealerPasswordStrengthUI('dealer-reset-password', 'dealer-reset-confirm-password', 'dealer-reset-strength-hints');
}

async function handleDealerResetPassword(e) {
  e.preventDefault();
  setAuthFeedbackBox('dealer-reset-feedback', '', '');

  const token = document.getElementById('dealer-reset-token-input')?.value || dealerAuthState.activeResetToken;
  const password = document.getElementById('dealer-reset-password')?.value || '';
  const confirmPassword = document.getElementById('dealer-reset-confirm-password')?.value || '';
  const btn = document.getElementById('dealer-reset-submit-btn');

  const policy = validateDealerPasswordRules(password, confirmPassword);
  if (!policy.ok) {
    setAuthFeedbackBox('dealer-reset-feedback', 'error', policy.message);
    showToast('Password Requirements', policy.message, 'error');
    return;
  }

  if (btn) btn.disabled = true;
  try {
    let res = await callDealerAuthApi({
      action: 'reset-password',
      token,
      password,
      confirmPassword
    });

    if (res.networkFallback) {
      const claims = decodeJwtPayloadUnsafe(token);
      if (!claims || claims.purpose !== 'dealer_reset' || !claims.exp || claims.exp <= Math.floor(Date.now() / 1000)) {
        res = { ok: false, message: 'This password reset link has expired. Please request a new one.' };
      } else {
        const newPasswordHash = await pbkdf2HashFallback(password);
        try {
          const store = JSON.parse(localStorage.getItem(DEALER_LOCAL_RESET_KEY) || '{}');
          if (store[token]) store[token].used = true;
          localStorage.setItem(DEALER_LOCAL_RESET_KEY, JSON.stringify(store));
        } catch {}
        res = {
          ok: true,
          email: claims.email,
          newPasswordHash,
          message: 'Password updated securely! Redirecting to Dealer Portal Login...'
        };
      }
    }

    if (!res.ok) {
      setAuthFeedbackBox('dealer-reset-feedback', 'error', res.message || 'Could not reset password.');
      showToast('Reset Failed', res.message || 'Expired or invalid token.', 'error');
      return;
    }

    const emailLower = (res.email || dealerAuthState.activeResetEmail || '').toLowerCase();
    const dealerMatch = (appState.dealers || []).find(d => (d.email || '').toLowerCase() === emailLower);
    if (dealerMatch && res.newPasswordHash) {
      dealerMatch.passwordHash = res.newPasswordHash;
      if (typeof sbUpsertRecord === 'function' && typeof mapDealerToRow === 'function') {
        sbUpsertRecord('dealers', mapDealerToRow(dealerMatch));
      }
    }
    const reqMatch = (appState.dealerRequests || []).find(r => (r.email || '').toLowerCase() === emailLower);
    if (reqMatch && res.newPasswordHash) {
      reqMatch.passwordHash = res.newPasswordHash;
      if (typeof sbUpsertRecord === 'function' && typeof mapRequestToRow === 'function') {
        sbUpsertRecord('dealer_requests', mapRequestToRow(reqMatch));
      }
    }
    saveAllState();

    document.getElementById('dealer-reset-form')?.reset();
    dealerAuthState.activeResetToken = '';
    setAuthFeedbackBox('dealer-reset-feedback', 'success', res.message || 'Password updated! Redirecting to login...');
    showToast('Password Updated!', 'Sign in now with your new password.', 'success');

    if (typeof window.history?.replaceState === 'function') {
      window.history.replaceState({}, '', '/dealer-portal');
    }

    setTimeout(() => {
      switchView('dealer-portal');
      const loginEmail = document.getElementById('dealer-login-email');
      if (loginEmail && emailLower) loginEmail.value = emailLower;
      setAuthFeedbackBox('dealer-login-feedback', 'success', 'Password reset complete! Sign in with your new password.');
    }, 900);
  } finally {
    if (btn) btn.disabled = false;
  }
}
