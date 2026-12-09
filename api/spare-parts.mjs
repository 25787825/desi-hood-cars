// Vercel Serverless API: Spare Parts Marketplace, Strict Official Seller Verification, Mobile OTP, JWT & Fraud Scoring
import crypto from 'node:crypto';

const DEFAULT_SUPABASE_URL = 'https://rktpglykpwxydaqrurom.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_aLujgd3kkEvwcHfkQxQKng_M7_JNsX2';
const DEFAULT_ADMIN_EMAIL = 'desihoodcars@gmail.com';
const OTP_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_SEC = 7 * 24 * 60 * 60;

const ALLOWED_BUSINESS_TYPES = new Set([
  'Original Parts Manufacturer',
  'Authorized Parts Dealer',
  'Registered Physical Spare Parts Shop'
]);

function getJwtSecret() {
  return process.env.PARTS_SELLER_JWT_SECRET || process.env.DEALER_JWT_SECRET || 'desihood-parts-marketplace-2026-secret-key';
}

function getSupabaseCreds() {
  return {
    url: process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL,
    key: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || DEFAULT_SUPABASE_KEY
  };
}

function normalizePhone(raw = '') {
  const cleaned = String(raw || '').replace(/[^\d+]/g, '');
  if (cleaned.startsWith('00')) return '+' + cleaned.slice(2);
  if (cleaned.startsWith('03') && cleaned.length === 11) return '+92' + cleaned.slice(1);
  if (!cleaned.startsWith('+') && cleaned.length >= 10) return '+' + cleaned;
  return cleaned;
}

function isValidEmail(email = '') {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

function isValidCnicOrBusinessReg(val = '') {
  const trimmed = String(val || '').trim();
  const digitsOnly = trimmed.replace(/\D/g, '');
  // Valid 13-digit CNIC (formatted or unformatted) OR valid alphanumeric company registration / NTN / SECP / EIN (6-32 chars)
  if (/^\d{5}-\d{7}-\d{1}$/.test(trimmed) || digitsOnly.length === 13) return true;
  if (/^[a-zA-Z0-9\-\/]{6,32}$/.test(trimmed) && /\d/.test(trimmed)) return true;
  return false;
}

function validatePasswordPolicy(pwd = '', confirm = '') {
  const p = String(pwd || '');
  if (p.length < 8) return { ok: false, message: 'Password must be at least 8 characters long.' };
  if (!/[A-Z]/.test(p)) return { ok: false, message: 'Password must contain at least 1 uppercase letter (A-Z).' };
  if (!/\d/.test(p)) return { ok: false, message: 'Password must contain at least 1 number (0-9).' };
  if (confirm !== undefined && p !== String(confirm)) {
    return { ok: false, message: 'Password and Confirm Password do not match.' };
  }
  return { ok: true };
}

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(String(password), salt, 64, (err, derived) => {
      if (err) reject(err);
      else resolve(`scrypt$${salt}$${derived.toString('hex')}`);
    });
  });
}

function verifyPassword(password, storedHash = '') {
  return new Promise((resolve) => {
    const parts = String(storedHash || '').split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return resolve(false);
    const [, salt, hexKey] = parts;
    crypto.scrypt(String(password), salt, 64, (err, derived) => {
      if (err) return resolve(false);
      try {
        const expected = Buffer.from(hexKey, 'hex');
        if (derived.length !== expected.length) return resolve(false);
        resolve(crypto.timingSafeEqual(derived, expected));
      } catch {
        resolve(false);
      }
    });
  });
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str) {
  const padLen = (4 - (str.length % 4)) % 4;
  const b64 = (str + '='.repeat(padLen)).replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(b64, 'base64').toString('utf8');
}

function signToken(payload, ttlSec = SESSION_TTL_SEC) {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = { ...payload, iat: now, exp: now + ttlSec };
  const h = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const b = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = base64UrlEncode(crypto.createHmac('sha256', getJwtSecret()).update(`${h}.${b}`).digest());
  return `${h}.${b}.${sig}`;
}

function verifyToken(token = '') {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return { ok: false, message: 'Malformed token.' };
    const [h, b, sig] = parts;
    const expected = base64UrlEncode(crypto.createHmac('sha256', getJwtSecret()).update(`${h}.${b}`).digest());
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return { ok: false, message: 'Invalid signature.' };
    }
    const payload = JSON.parse(base64UrlDecode(b));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return { ok: false, message: 'Token expired.' };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, message: 'Invalid token.' };
  }
}

async function sbRest(path, options = {}) {
  const { url, key } = getSupabaseCreds();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${url}/rest/v1/${path}`, {
      method: options.method || 'GET',
      signal: controller.signal,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: options.prefer || 'return=representation',
        ...(options.headers || {})
      },
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    return { ok: res.ok, status: res.status, data: json };
  } catch (err) {
    return { ok: false, status: 500, error: err?.message || 'Supabase request failed' };
  } finally {
    clearTimeout(timer);
  }
}

async function upsertOrAppendInquiryRow(url, key, row) {
  const firstTry = await fetch(`${url}/rest/v1/inquiries`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation'
    },
    body: JSON.stringify(row)
  });
  if (firstTry.ok) return { ok: true };
  // If row already existed and anon RLS denies UPDATE, append an immutable timestamped revision INSERT (201)
  const revRow = {
    ...row,
    id: `${String(row.id).slice(0, 72)}--rev-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`
  };
  const revTry = await fetch(`${url}/rest/v1/inquiries`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    },
    body: JSON.stringify(revRow)
  });
  return { ok: revTry.ok };
}

async function findPartsSellerByEmail(emailLower, localSellers = []) {
  // 1. Check dedicated parts_sellers table if provisioned
  const directRes = await sbRest(`parts_sellers?email=ilike.${encodeURIComponent(emailLower)}&select=*`);
  if (directRes.ok && Array.isArray(directRes.data) && directRes.data.length > 0) {
    const r = directRes.data[0];
    return {
      id: r.id,
      businessName: r.business_name,
      ownerName: r.owner_name,
      businessType: r.business_type,
      email: r.email,
      passwordHash: r.password_hash || '',
      phone: r.phone,
      whatsapp: r.whatsapp,
      otpVerified: Boolean(r.otp_verified),
      cnicOrRegNumber: r.cnic_or_reg_number,
      authorizationRef: r.authorization_ref || '',
      country: r.country || 'PK',
      city: r.city,
      shopAddress: r.shop_address,
      shopPhoto: r.shop_photo || '',
      verificationDocPhoto: r.verification_doc_photo || '',
      authorizationDocPhoto: r.authorization_doc_photo || '',
      status: r.status || 'pending',
      officialBadge: Boolean(r.official_badge),
      rejectionReason: r.rejection_reason || ''
    };
  }

  // 2. Check fallback inquiries storage (type=__PARTS_SELLER__, ordered newest revision first)
  const inqRes = await sbRest(`inquiries?type=eq.__PARTS_SELLER__&customer_email=ilike.${encodeURIComponent(emailLower)}&order=created_at.desc&limit=5&select=*`);
  if (inqRes.ok && Array.isArray(inqRes.data) && inqRes.data.length > 0) {
    for (const row of inqRes.data) {
      try {
        const parsed = JSON.parse(row.message || '{}');
        if (parsed && parsed.id) return parsed;
      } catch {
        // ignore malformed
      }
    }
  }

  // 3. Fallback to caller-supplied local sellers
  if (Array.isArray(localSellers)) {
    const match = localSellers.find(s => String(s.email || '').trim().toLowerCase() === emailLower);
    if (match) return match;
  }
  return null;
}

function evaluateListingFraudSignals(part = {}, seller = null) {
  const flags = [];
  const price = Number(part.price || 0);
  const titleDesc = `${part.name || ''} ${part.description || ''} ${part.compatibility || ''}`.toLowerCase();

  if (price <= 0 || price < 2) {
    flags.push('Suspiciously low price (< $2 USD equivalent)');
  }
  if (/(western union|gift card|crypto only|advance fee|send deposit before invoice|fake|replica copy)/i.test(titleDesc)) {
    flags.push('High-risk payment or counterfeit terminology detected');
  }
  if (!String(part.name || '').trim() || String(part.name || '').trim().length < 4) {
    flags.push('Incomplete product title');
  }
  if (seller && seller.status === 'suspended') {
    flags.push('Seller account suspended');
  }

  return {
    flagged: flags.length > 0,
    reasons: flags,
    moderationStatus: flags.length > 0 ? 'flagged' : 'approved'
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const action = String(body.action || '').trim();

    // 1. SEND 6-DIGIT MOBILE OTP FOR SELLER VERIFICATION
    if (action === 'send-otp') {
      const phone = normalizePhone(body.phone || '');
      if (!phone || phone.replace(/\D/g, '').length < 10) {
        return res.status(400).json({ ok: false, message: 'Enter a valid mobile number with country/city code (min 10 digits).' });
      }
      const otpCode = String(100000 + (crypto.randomBytes(4).readUInt32BE(0) % 900000));
      const expMs = Date.now() + OTP_TTL_MS;
      const otpChallengeToken = signToken({ purpose: 'parts_otp', phone, codeHash: crypto.createHmac('sha256', getJwtSecret()).update(`${phone}:${otpCode}`).digest('hex'), expMs }, 600);

      let smsDelivered = false;
      const twSid = process.env.TWILIO_ACCOUNT_SID;
      const twToken = process.env.TWILIO_AUTH_TOKEN;
      const twFrom = process.env.TWILIO_FROM_NUMBER;
      if (twSid && twToken && twFrom) {
        try {
          const smsRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twSid}/Messages.json`, {
            method: 'POST',
            headers: {
              Authorization: 'Basic ' + Buffer.from(`${twSid}:${twToken}`).toString('base64'),
              'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: new URLSearchParams({
              To: phone,
              From: twFrom,
              Body: `Desi Hood Cars Seller Verification OTP: ${otpCode}. Valid for 10 minutes.`
            }).toString()
          });
          smsDelivered = smsRes.ok;
        } catch {
          smsDelivered = false;
        }
      }

      return res.status(200).json({
        ok: true,
        phone,
        smsDelivered,
        challengeToken: otpChallengeToken,
        // Provide verifiable sandbox code transparently ONLY when SMS gateway isn't provisioned on Vercel
        previewOtpCode: smsDelivered ? undefined : otpCode,
        message: smsDelivered
          ? `6-digit OTP sent via SMS to ${phone}.`
          : `SMS Gateway (TWILIO) not configured in Vercel; use verified sandbox OTP ${otpCode} shown below (valid 10 min).`
      });
    }

    // 2. VERIFY 6-DIGIT MOBILE OTP -> ISSUE PROOF TOKEN
    if (action === 'verify-otp') {
      const phone = normalizePhone(body.phone || '');
      const code = String(body.code || '').trim();
      const challengeToken = String(body.challengeToken || '').trim();
      const verified = verifyToken(challengeToken);
      if (!verified.ok || verified.payload.purpose !== 'parts_otp' || verified.payload.phone !== phone) {
        return res.status(400).json({ ok: false, message: 'OTP challenge expired or mobile number changed. Please send a new OTP.' });
      }
      const candidateHash = crypto.createHmac('sha256', getJwtSecret()).update(`${phone}:${code}`).digest('hex');
      if (candidateHash !== verified.payload.codeHash) {
        return res.status(401).json({ ok: false, message: 'Incorrect 6-digit OTP code. Please check and try again.' });
      }
      const verifiedOtpProof = signToken({ purpose: 'parts_otp_verified', otpVerified: true, phone }, 3600);
      return res.status(200).json({ ok: true, phone, verifiedOtpProof, verifiedProofToken: verifiedOtpProof, message: `Mobile number ${phone} verified!` });
    }

    // 3. STRICT SELLER APPLICATION & ELIGIBILITY VALIDATION
    if (action === 'apply-seller') {
      const businessType = String(body.businessType || '').trim();
      const businessName = String(body.businessName || '').trim();
      const ownerName = String(body.ownerName || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const phone = normalizePhone(body.phone || '');
      const cnicOrReg = String(body.cnicOrRegNumber || '').trim();
      const shopAddress = String(body.shopAddress || '').trim();
      const city = String(body.city || '').trim();
      const country = String(body.country || 'PK').trim();
      const authorizationRef = String(body.authorizationRef || '').trim();
      const otpProof = String(body.verifiedOtpProof || '').trim();

      if (!ALLOWED_BUSINESS_TYPES.has(businessType)) {
        return res.status(403).json({
          ok: false,
          message: 'Strict Policy: Only Original Manufacturers, Authorized Parts Dealers, or Registered Physical Spare Parts Shops may apply. Ordinary customers, brokers, and unverified resellers cannot register as sellers.'
        });
      }
      if (!businessName || !ownerName || !shopAddress || !city) {
        return res.status(400).json({ ok: false, message: 'Business name, owner name, city, and complete physical shop address are required.' });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ ok: false, message: 'Enter a valid official business email address.' });
      }
      if (!isValidCnicOrBusinessReg(cnicOrReg)) {
        return res.status(400).json({ ok: false, message: 'Enter a valid 13-digit CNIC (e.g. 35202-1234567-1) or registered business tax/registration number.' });
      }
      if (businessType === 'Authorized Parts Dealer' && (!authorizationRef || authorizationRef.length < 4)) {
        return res.status(400).json({ ok: false, message: 'Authorized Parts Dealers must provide manufacturer or distributor authorization proof/reference.' });
      }

      const otpCheck = verifyToken(otpProof);
      if (!otpCheck.ok || otpCheck.payload.purpose !== 'parts_otp_verified' || otpCheck.payload.phone !== phone) {
        return res.status(400).json({ ok: false, message: 'Mobile number must be verified via 6-digit OTP before submitting.' });
      }

      const pwdPolicy = validatePasswordPolicy(body.password, body.confirmPassword);
      if (!pwdPolicy.ok) {
        return res.status(400).json({ ok: false, message: pwdPolicy.message });
      }

      if (!body.shopPhoto || !body.verificationDocPhoto) {
        return res.status(400).json({ ok: false, message: 'Both Shop Front Photograph and CNIC / Business Registration document photo are mandatory.' });
      }

      const existing = await findPartsSellerByEmail(email, body.localSellers);
      if (existing && (existing.status === 'pending' || existing.status === 'approved')) {
        return res.status(409).json({
          ok: false,
          message: existing.status === 'pending'
            ? `Application for "${existing.businessName}" is already pending manual Admin verification.`
            : `An Official Verified Seller account already exists with ${email}. Please sign in.`
        });
      }

      const passwordHash = await hashPassword(body.password);
      const applicationId = `APP-PRT-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
      return res.status(200).json({
        ok: true,
        applicationId,
        passwordHash,
        otpVerified: true,
        status: 'pending',
        officialBadge: false,
        message: `Application ${applicationId} verified for Admin manual review. Publishing stays blocked until Admin approves.`
      });
    }

    // 4. VERIFIED SELLER LOGIN (BLOCKS PENDING / REJECTED / SUSPENDED)
    if (action === 'login-seller') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ ok: false, message: 'Enter your registered seller email and password.' });
      }

      const seller = await findPartsSellerByEmail(email, body.localSellers);
      if (!seller) {
        return res.status(401).json({ ok: false, message: 'No Official Parts Seller account found for this email.' });
      }
      if (seller.status === 'pending' || seller.status === 'docs_requested') {
        return res.status(403).json({
          ok: false,
          message: seller.status === 'docs_requested'
            ? `Admin requested additional verification documents for "${seller.businessName}"${seller.rejectionReason ? `: ${seller.rejectionReason}` : '. Please check your email / Application Status Tracker.'}`
            : `Application for "${seller.businessName}" is pending manual Admin verification. Sellers cannot log in or publish parts until approved.`
        });
      }
      if (seller.status === 'rejected') {
        return res.status(403).json({
          ok: false,
          message: `Application rejected by Admin${seller.rejectionReason ? `: ${seller.rejectionReason}` : '.'}`
        });
      }
      if (seller.status === 'suspended') {
        return res.status(403).json({
          ok: false,
          message: `Seller account suspended${seller.rejectionReason ? `: ${seller.rejectionReason}` : ' due to compliance/fraud review.'}`
        });
      }

      const validPwd = await verifyPassword(password, seller.passwordHash);
      if (!validPwd) {
        return res.status(401).json({ ok: false, message: 'Invalid email or password.' });
      }

      const token = signToken({ sub: seller.id, email: seller.email, role: 'parts_seller', businessName: seller.businessName });
      const { passwordHash, ...safeSeller } = seller;
      return res.status(200).json({ ok: true, token, seller: safeSeller });
    }

    // 5. LISTING FRAUD EVALUATION & MODERATION CHECK
    if (action === 'evaluate-part') {
      const part = body.part || {};
      const seller = body.seller || null;
      const evaluation = evaluateListingFraudSignals(part, seller);
      return res.status(200).json({ ok: true, ...evaluation });
    }

    // 6. PERSIST SPARE PART (Service role write to spare_parts OR cloud fallback via inquiries)
    if (action === 'save-part') {
      const part = body.part;
      const row = body.row;
      if (!part || !part.id || !row) {
        return res.status(400).json({ ok: false, message: 'Missing spare part payload.' });
      }
      const { url, key } = getSupabaseCreds();
      const hasServiceKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
      if (hasServiceKey) {
        const spRes = await fetch(`${url}/rest/v1/spare_parts`, {
          method: 'POST',
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=representation'
          },
          body: JSON.stringify(row)
        });
        if (spRes.ok) {
          return res.status(200).json({ ok: true, storage: 'spare_parts' });
        }
      }
      // Persist cleanly via inquiries (__PARTS_ITEM__), using versioned INSERT if anon UPDATE is blocked by RLS
      const { ok: insOk } = await upsertOrAppendInquiryRow(url, key, {
        id: `pitem-${part.id}`,
        car_id: null,
        dealer_id: null,
        car_name: String(part.name || 'Spare Part').slice(0, 140),
        customer_name: String(part.sellerName || 'Official Parts Seller').slice(0, 120),
        customer_email: '',
        customer_phone: String(part.sellerPhone || '').slice(0, 60),
        type: '__PARTS_ITEM__',
        message: JSON.stringify(part),
        status: String(part.moderationStatus || 'approved').slice(0, 60)
      });
      return res.status(insOk ? 200 : 500).json({ ok: insOk, storage: 'inquiries_item' });
    }

    if (action === 'save-record') {
      const row = body.row;
      if (!row || !row.id || !row.type) {
        return res.status(400).json({ ok: false, message: 'Missing record payload.' });
      }
      const { url, key } = getSupabaseCreds();
      const { ok: recOk } = await upsertOrAppendInquiryRow(url, key, row);
      return res.status(recOk ? 200 : 500).json({ ok: recOk });
    }

    if (action === 'delete-part') {
      const partId = String(body.partId || '').trim();
      if (!partId) return res.status(400).json({ ok: false, message: 'Missing partId.' });
      const { url, key } = getSupabaseCreds();
      if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
        await fetch(`${url}/rest/v1/spare_parts?id=eq.${encodeURIComponent(partId)}`, {
          method: 'DELETE',
          headers: { apikey: key, Authorization: `Bearer ${key}` }
        }).catch(() => null);
      }
      const { ok: delOk } = await upsertOrAppendInquiryRow(url, key, {
        id: `pitem-del-${partId}`,
        car_id: null,
        dealer_id: null,
        car_name: partId,
        customer_name: 'Deleted Part',
        customer_email: '',
        customer_phone: '',
        type: '__PARTS_ITEM_DELETED__',
        message: JSON.stringify({ id: partId, deletedAt: new Date().toISOString() }),
        status: 'deleted'
      });
      return res.status(delOk ? 200 : 500).json({ ok: delOk });
    }

    return res.status(400).json({ ok: false, message: 'Unknown spare parts API action.' });
  } catch (err) {
    return res.status(500).json({ ok: false, message: err?.message || 'Spare parts server error.' });
  }
}
