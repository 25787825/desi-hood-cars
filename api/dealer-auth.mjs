import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

const DEFAULT_SUPABASE_URL = 'https://rktpglykpwxydaqrurom.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_aLujgd3kkEvwcHfkQxQKng_M7_JNsX2';
const SESSION_TTL_SEC = 24 * 60 * 60; // 24 hours
const RESET_TOKEN_TTL_SEC = 60 * 60;  // 1 hour

function getJwtSecret() {
  return process.env.DEALER_JWT_SECRET || process.env.ADMIN_RECOVERY_SECRET || process.env.RESEND_API_KEY || 'desihood-cars-dealer-auth-secret-2026';
}

function getSupabaseCreds() {
  const url = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY;
  return { url, key };
}

function isValidEmail(email = '') {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function validatePasswordPolicy(password = '', confirmPassword = '') {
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

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(String(password), salt, 64);
  return `scrypt$${salt}$${Buffer.from(derived).toString('hex')}`;
}

export async function verifyPassword(password, storedHash = '') {
  const raw = String(storedHash || '');
  const parts = raw.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexKey] = parts;
  if (!salt || !hexKey) return false;
  try {
    const derived = await scryptAsync(String(password || ''), salt, 64);
    const keyBuf = Buffer.from(hexKey, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(Buffer.from(derived), keyBuf);
  } catch {
    return false;
  }
}

function signJwt(payload, expiresInSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds })).toString('base64url');
  const data = `${header}.${body}`;
  const sig = crypto.createHmac('sha256', getJwtSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyJwt(token = '') {
  const raw = String(token || '').trim();
  const segments = raw.split('.');
  if (segments.length !== 3) return { ok: false, reason: 'malformed', message: 'Invalid security token format.' };
  const [header, body, sig] = segments;
  const data = `${header}.${body}`;
  const expected = crypto.createHmac('sha256', getJwtSecret()).update(data).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return { ok: false, reason: 'signature', message: 'Invalid or tampered security token.' };
  }
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || now > payload.exp) {
      return { ok: false, reason: 'expired', message: 'This password reset link or session has expired. Please request a new one.' };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, reason: 'parse', message: 'Corrupted security token.' };
  }
}

function sha256Hex(val = '') {
  return crypto.createHash('sha256').update(String(val || '')).digest('hex');
}

function sanitizeSafeOrigin(rawOrigin = '') {
  const fallback = 'https://desi-hood-cars.vercel.app';
  const trimmed = String(rawOrigin || '').trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) return fallback;
    return parsed.origin;
  } catch {
    return fallback;
  }
}

async function sbRestQuery(table, queryString = '') {
  const { url, key } = getSupabaseCreds();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${url}/rest/v1/${table}${queryString}`, {
      signal: controller.signal,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: 'application/json'
      }
    });
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) ? rows : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function sbRestPatch(table, id, patchObj) {
  const { url, key } = getSupabaseCreds();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${url}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      signal: controller.signal,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify(patchObj)
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function sanitizePublicDealer(d) {
  return {
    id: d.id,
    name: d.name,
    owner: d.owner || '',
    email: d.email,
    phone: d.phone || '',
    whatsapp: d.whatsapp || '',
    location: d.location || '',
    country: d.country || 'US',
    avatar: d.avatar || '',
    verified: d.verified !== false,
    banned: Boolean(d.banned)
  };
}

async function findDealerByEmail(emailLower, localDealers = []) {
  const rows = await sbRestQuery('dealers', `?email=ilike.${encodeURIComponent(emailLower)}&select=*`);
  const dbMatch = Array.isArray(rows) ? rows.find(r => String(r.email || '').trim().toLowerCase() === emailLower) : null;
  const localMatch = Array.isArray(localDealers)
    ? localDealers.find(d => String(d.email || '').trim().toLowerCase() === emailLower)
    : null;
  if (dbMatch && localMatch) {
    return {
      ...localMatch,
      ...dbMatch,
      passwordHash: dbMatch.password_hash || localMatch.passwordHash || '',
      resetTokenHash: dbMatch.reset_token_hash || localMatch.resetTokenHash || '',
      resetTokenExpires: dbMatch.reset_token_expires || localMatch.resetTokenExpires || null
    };
  }
  if (dbMatch) {
    return {
      ...dbMatch,
      passwordHash: dbMatch.password_hash || '',
      resetTokenHash: dbMatch.reset_token_hash || '',
      resetTokenExpires: dbMatch.reset_token_expires || null
    };
  }
  return localMatch || null;
}

async function findRequestByEmail(emailLower, localRequests = []) {
  const rows = await sbRestQuery('dealer_requests', `?email=ilike.${encodeURIComponent(emailLower)}&select=*&order=submitted_at.desc`);
  const dbMatch = Array.isArray(rows) ? rows.find(r => String(r.email || '').trim().toLowerCase() === emailLower) : null;
  const localMatch = Array.isArray(localRequests)
    ? localRequests.find(r => String(r.email || '').trim().toLowerCase() === emailLower)
    : null;
  const merged = dbMatch || localMatch;
  if (!merged) return null;
  return {
    ...merged,
    passwordHash: dbMatch?.password_hash || localMatch?.passwordHash || ''
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const action = String(body.action || '').trim();

    // 1. REGISTER DEALER PASSWORD HASHING & VALIDATION
    if (action === 'register') {
      const email = String(body.email || '').trim().toLowerCase();
      const name = String(body.name || '').trim();
      const owner = String(body.owner || '').trim();
      if (!name || !owner) {
        return res.status(400).json({ ok: false, message: 'Dealership Name and Owner Name are required.' });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ ok: false, message: 'Please enter a valid business email address.' });
      }

      const policy = validatePasswordPolicy(body.password, body.confirmPassword);
      if (!policy.ok) {
        return res.status(400).json({ ok: false, message: policy.message });
      }

      const existingDealer = await findDealerByEmail(email, body.localDealers);
      if (existingDealer && existingDealer.passwordHash) {
        return res.status(409).json({ ok: false, message: 'A registered dealer account already exists with this email. Please sign in or use Forgot Password.' });
      }
      const existingReq = await findRequestByEmail(email, body.localRequests);
      if (existingReq && existingReq.status === 'pending') {
        return res.status(409).json({ ok: false, message: 'A dealer application with this email is already pending Owner approval.' });
      }

      const passwordHash = await hashPassword(body.password);
      return res.status(200).json({
        ok: true,
        passwordHash,
        message: 'Dealer credentials securely validated and hashed.'
      });
    }

    // 2. DEALER PORTAL LOGIN (EMAIL + PASSWORD -> JWT SESSION)
    if (action === 'login') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ ok: false, message: 'Please enter both your registered email address and password.' });
      }

      const dealer = await findDealerByEmail(email, body.localDealers);
      if (!dealer) {
        const reqMatch = await findRequestByEmail(email, body.localRequests);
        if (reqMatch) {
          if (reqMatch.status === 'pending') {
            return res.status(403).json({
              ok: false,
              message: `Application for "${reqMatch.name}" is still pending Owner approval in the Dealer Request Box.`
            });
          }
          if (reqMatch.status === 'rejected') {
            return res.status(403).json({
              ok: false,
              message: `Application for "${reqMatch.name}" was declined (${reqMatch.reviewNote || 'Review note unavailable'}).`
            });
          }
        }
        return res.status(401).json({ ok: false, message: 'Invalid email or password.' });
      }

      if (dealer.banned) {
        return res.status(403).json({
          ok: false,
          message: `This dealership account is suspended: ${dealer.banReason || dealer.ban_reason || 'Contact Desi Hood Cars Admin.'}`
        });
      }

      if (!dealer.passwordHash) {
        return res.status(401).json({
          ok: false,
          message: 'No password has been set for this dealership yet. Click "Forgot Password?" below to create your password.'
        });
      }

      const validPwd = await verifyPassword(password, dealer.passwordHash);
      if (!validPwd) {
        return res.status(401).json({ ok: false, message: 'Invalid email or password.' });
      }

      const publicDealer = sanitizePublicDealer(dealer);
      const token = signJwt(
        {
          sub: publicDealer.id,
          email: publicDealer.email.toLowerCase(),
          name: publicDealer.name,
          role: 'dealer'
        },
        SESSION_TTL_SEC
      );

      return res.status(200).json({
        ok: true,
        token,
        expiresIn: SESSION_TTL_SEC,
        dealer: publicDealer,
        message: `Welcome back, ${publicDealer.name}!`
      });
    }

    // 3. VERIFY JWT SESSION TOKEN
    if (action === 'verify-session') {
      const authHeader = req.headers?.authorization || '';
      const rawToken = body.token || authHeader.replace(/^Bearer\s+/i, '');
      const check = verifyJwt(rawToken);
      if (!check.ok || check.payload?.role !== 'dealer') {
        return res.status(401).json({ ok: false, message: check.message || 'Unauthenticated dealer session.' });
      }
      return res.status(200).json({ ok: true, session: check.payload });
    }

    // 4. FORGOT PASSWORD (GENERATE 1-HOUR TOKEN + EMAIL / CONSOLE RESET URL)
    if (action === 'forgot-password') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        return res.status(400).json({ ok: false, message: 'Please enter a valid registered dealer email address.' });
      }

      const dealer = await findDealerByEmail(email, body.localDealers);
      const pendingReq = !dealer ? await findRequestByEmail(email, body.localRequests) : null;
      const target = dealer || pendingReq;
      if (!target) {
        return res.status(404).json({ ok: false, message: 'No registered dealer account found for that email address.' });
      }
      if (dealer && dealer.banned) {
        return res.status(403).json({ ok: false, message: 'Suspended dealer accounts cannot reset passwords.' });
      }

      const jti = crypto.randomBytes(16).toString('hex');
      const pwdFp = sha256Hex(target.passwordHash || 'unset').slice(0, 16);
      const resetToken = signJwt(
        {
          purpose: 'dealer_reset',
          sub: target.id,
          email,
          targetType: dealer ? 'dealer' : 'request',
          jti,
          pwdFp
        },
        RESET_TOKEN_TTL_SEC
      );
      const tokenHash = sha256Hex(resetToken);
      const expiresAtIso = new Date(Date.now() + RESET_TOKEN_TTL_SEC * 1000).toISOString();

      if (dealer) {
        await sbRestPatch('dealers', dealer.id, {
          reset_token_hash: tokenHash,
          reset_token_expires: expiresAtIso
        });
      }

      const safeOrigin = sanitizeSafeOrigin(body.origin);
      const resetUrl = `${safeOrigin}/reset-password?token=${encodeURIComponent(resetToken)}&email=${encodeURIComponent(email)}`;
      console.log(`[DEALER PASSWORD RESET URL] (${email}, valid 1 hour): ${resetUrl}`);

      const resendKey = process.env.RESEND_API_KEY;
      let emailSent = false;
      if (resendKey) {
        const fromEmail = process.env.RESEND_FROM_EMAIL || 'Desi Hood Cars Security <onboarding@resend.dev>';
        const mailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [email],
            subject: 'Desi Hood Cars Dealer Portal — Password Reset Link (Valid 1 Hour)',
            html: `
              <div style="font-family:Arial,sans-serif;background:#0b0f19;color:#f1f5f9;padding:28px;border-radius:14px;max-width:520px;margin:0 auto;">
                <h2 style="margin:0 0 8px;color:#ffffff;">Desi Hood Cars &bull; Dealer Password Reset</h2>
                <p style="font-size:13px;color:#94a3b8;margin:0 0 18px;">We received a password reset request for <strong>${target.name || email}</strong>. Click the button below within 1 hour to set a new password.</p>
                <p style="text-align:center;margin:22px 0;">
                  <a href="${resetUrl}" style="display:inline-block;padding:12px 24px;border-radius:10px;background:#f59e0b;color:#0b0f19;font-weight:800;text-decoration:none;">Reset Dealer Password</a>
                </p>
                <p style="font-size:11px;color:#64748b;word-break:break-all;">Direct link: ${resetUrl}</p>
              </div>
            `
          })
        });
        emailSent = mailRes.ok;
      }

      return res.status(200).json({
        ok: true,
        emailSent,
        smtpConfigured: Boolean(resendKey),
        expiresInMinutes: 60,
        resetUrl: emailSent ? undefined : resetUrl,
        resetTokenHash: tokenHash,
        resetTokenExpires: expiresAtIso,
        message: emailSent
          ? `A password reset link valid for 1 hour has been sent to ${email}.`
          : `Password reset link generated (valid for 1 hour). SMTP email is not configured on this server, so the reset URL has been logged for testing.`
      });
    }

    // 5. VALIDATE RESET TOKEN
    if (action === 'validate-reset-token') {
      const check = verifyJwt(body.token);
      if (!check.ok || check.payload?.purpose !== 'dealer_reset') {
        return res.status(400).json({ ok: false, message: check.message || 'Invalid or expired password reset link.' });
      }
      const dealer = await findDealerByEmail(check.payload.email, body.localDealers);
      const reqMatch = !dealer ? await findRequestByEmail(check.payload.email, body.localRequests) : null;
      const target = dealer || reqMatch;
      if (target) {
        const currentFp = sha256Hex(target.passwordHash || 'unset').slice(0, 16);
        if (currentFp !== check.payload.pwdFp) {
          return res.status(400).json({ ok: false, message: 'This password reset link has already been used or superseded. Please request a new link.' });
        }
      }
      return res.status(200).json({
        ok: true,
        email: check.payload.email,
        message: 'Reset token verified.'
      });
    }

    // 6. RESET PASSWORD (VALIDATE TOKEN + UPDATE HASHED PASSWORD)
    if (action === 'reset-password') {
      const check = verifyJwt(body.token);
      if (!check.ok || check.payload?.purpose !== 'dealer_reset') {
        return res.status(400).json({ ok: false, message: check.message || 'Password reset link is invalid or has expired.' });
      }
      const policy = validatePasswordPolicy(body.password, body.confirmPassword);
      if (!policy.ok) {
        return res.status(400).json({ ok: false, message: policy.message });
      }

      const emailLower = String(check.payload.email || '').trim().toLowerCase();
      const dealer = await findDealerByEmail(emailLower, body.localDealers);
      const reqMatch = !dealer ? await findRequestByEmail(emailLower, body.localRequests) : null;
      const target = dealer || reqMatch;
      if (target) {
        const currentFp = sha256Hex(target.passwordHash || 'unset').slice(0, 16);
        if (currentFp !== check.payload.pwdFp) {
          return res.status(400).json({ ok: false, message: 'This password reset link has already been used. Please request a new link.' });
        }
      }

      const newPasswordHash = await hashPassword(body.password);
      if (dealer) {
        await sbRestPatch('dealers', dealer.id, { password_hash: newPasswordHash });
        await sbRestPatch('dealers', dealer.id, {
          reset_token_hash: '',
          reset_token_expires: null
        });
      }
      if (reqMatch) {
        await sbRestPatch('dealer_requests', reqMatch.id, {
          password_hash: newPasswordHash
        });
      }

      return res.status(200).json({
        ok: true,
        email: emailLower,
        newPasswordHash,
        message: 'Your dealer password has been updated securely! Redirecting to Dealer Portal Login...'
      });
    }

    return res.status(400).json({ ok: false, message: 'Unsupported dealer-auth action.' });
  } catch (err) {
    console.error('api/dealer-auth error:', err);
    return res.status(500).json({ ok: false, message: err?.message || 'Authentication server error.' });
  }
}
