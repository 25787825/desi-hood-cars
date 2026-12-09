// Vercel Serverless API: Digital Buyer & Vehicle Seller Applications, Privacy Redaction,
// OTP Verification, Document Review (Approve / Reject / Request Additional Docs) & Status Notifications
import crypto from 'node:crypto';

const DEFAULT_SUPABASE_URL = 'https://rktpglykpwxydaqrurom.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_aLujgd3kkEvwcHfkQxQKng_M7_JNsX2';
const DEFAULT_ADMIN_EMAIL = 'desihoodcars@gmail.com';
const DEFAULT_ADMIN_PIN = process.env.OWNER_ADMIN_PIN || 'AHMAD2026';

function getSupabaseCreds() {
  return {
    url: process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL,
    key: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || DEFAULT_SUPABASE_KEY
  };
}

function getOtpSecret() {
  return process.env.PARTS_SELLER_JWT_SECRET || process.env.DEALER_JWT_SECRET || 'desihood-parts-marketplace-2026-secret-key';
}

function verifyOtpProofToken(token = '', phone = '') {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return false;
    const [h, b, sig] = parts;
    const expected = Buffer.from(
      crypto.createHmac('sha256', getOtpSecret()).update(`${h}.${b}`).digest()
    ).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return false;
    }
    const padLen = (4 - (b.length % 4)) % 4;
    const b64 = (b + '='.repeat(padLen)).replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
    if ((!payload.otpVerified && payload.purpose !== 'parts_otp_verified') || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return false;
    const normA = String(payload.phone || '').replace(/\D/g, '');
    const normB = String(phone || '').replace(/\D/g, '');
    return Boolean(normA && normB && (normA.endsWith(normB.slice(-9)) || normB.endsWith(normA.slice(-9))));
  } catch {
    return false;
  }
}

function generateApplicationId(prefix = 'APP-VEH') {
  const yr = new Date().getFullYear();
  const rnd = crypto.randomInt(100000, 999999);
  return `${prefix}-${yr}-${rnd}`;
}

function maskPrivateString(val = '', showStart = 4, showEnd = 2) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.length <= showStart + showEnd) return '••••';
  return `${s.slice(0, showStart)}••••${s.slice(-showEnd)}`;
}

function redactApplicationForPublic(app = {}) {
  return {
    applicationId: app.applicationId || app.id || '',
    kind: app.kind || 'vehicle_seller',
    status: app.status || 'pending',
    displayName: app.businessName || app.fullName || 'Verified Member',
    sellerType: app.sellerType || app.businessType || 'Dealer',
    city: app.city || '',
    country: app.country || '',
    verifiedBadge: app.status === 'approved',
    otpVerified: Boolean(app.otpVerified),
    reviewNote: app.reviewNote || '',
    requestedDocsNote: app.requestedDocsNote || '',
    submittedAt: app.submittedAt || app.createdAt || '',
    reviewedAt: app.reviewedAt || ''
    // Private fields NEVER returned: cnicNumber, fatherName, residentialAddress, bankAccount, private docs/files
  };
}

async function appendInquiryRow(row) {
  const { url, key } = getSupabaseCreds();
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

async function fetchDigitalApplications(queryStr = '') {
  const { url, key } = getSupabaseCreds();
  const res = await fetch(`${url}/rest/v1/inquiries?type=in.(%22__DIGITAL_APP__%22,%22__PARTS_SELLER__%22)&order=created_at.desc&limit=250&select=id,type,customer_email,customer_phone,message,status,created_at`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` }
  });
  if (!res.ok) return [];
  const rows = await res.json().catch(() => []);
  const seen = new Set();
  const list = [];
  for (const r of rows) {
    try {
      const obj = JSON.parse(r.message || '{}');
      const uniqueKey = obj.applicationId || obj.id;
      if (!uniqueKey || seen.has(uniqueKey)) continue;
      seen.add(uniqueKey);
      list.push(obj);
    } catch {}
  }
  const q = String(queryStr || '').trim().toLowerCase();
  if (!q) return list;
  return list.filter(a => {
    const appId = String(a.applicationId || a.id || '').toLowerCase();
    const em = String(a.email || '').toLowerCase();
    const ph = String(a.phone || a.mobile || '').replace(/\D/g, '');
    const qDigits = q.replace(/\D/g, '');
    return appId === q || em === q || (qDigits.length >= 7 && ph.endsWith(qDigits.slice(-9)));
  });
}

async function dispatchStatusNotifications({ applicantEmail, applicantPhone, whatsappNumber, applicationId, applicantName, status, note }) {
  const msg = `Desi Hood Cars Verification Update (${applicationId}): Hello ${applicantName}, your application status is now ${status.toUpperCase()}.${note ? ` Note: ${note}` : ''}`;
  const results = { emailSent: false, smsSent: false, whatsappUrl: '' };

  if (process.env.RESEND_API_KEY && applicantEmail) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL || 'Desi Hood Cars <onboarding@resend.dev>',
          to: [applicantEmail],
          subject: `Application Status Update (${applicationId}) — ${status.toUpperCase()}`,
          text: msg
        })
      });
      results.emailSent = r.ok;
    } catch {}
  }

  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER && applicantPhone) {
    try {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const auth = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
      const form = new URLSearchParams();
      form.set('To', applicantPhone);
      form.set('From', process.env.TWILIO_PHONE_NUMBER);
      form.set('Body', msg);
      const tRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString()
      });
      results.smsSent = tRes.ok;
    } catch {}
  }

  const waDigits = String(whatsappNumber || applicantPhone || '').replace(/[^\d]/g, '');
  if (waDigits) {
    results.whatsappUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`;
  }
  return results;
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const query = String(req.query?.q || '').trim();
    if (!query) return res.status(400).json({ ok: false, message: 'Provide Application ID, email, or phone to track status.' });
    const matches = await fetchDigitalApplications(query);
    return res.status(200).json({
      ok: true,
      count: matches.length,
      applications: matches.map(redactApplicationForPublic)
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method not allowed' });
  }

  let body = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch {
    body = {};
  }

  const action = String(body.action || '').trim();

  try {
    if (action === 'submit-application') {
      const kind = String(body.kind || 'vehicle_seller').trim();
      const fullName = String(body.fullName || '').trim();
      const fatherName = String(body.fatherName || '').trim();
      const cnicNumber = String(body.cnicNumber || '').trim();
      const phone = String(body.phone || '').trim();
      const whatsapp = String(body.whatsapp || phone).trim();
      const email = String(body.email || '').trim().toLowerCase();
      const address = String(body.address || '').trim();
      const consentGiven = Boolean(body.privacyConsent);

      if (!consentGiven) {
        return res.status(400).json({ ok: false, message: 'Consent is required before collecting and processing personal identity & ownership documents.' });
      }
      if (fullName.length < 3 || fatherName.length < 3) {
        return res.status(400).json({ ok: false, message: 'Full Name and Father\'s Name are required.' });
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return res.status(400).json({ ok: false, message: 'Valid Email Address is required.' });
      }
      if (phone.replace(/\D/g, '').length < 9) {
        return res.status(400).json({ ok: false, message: 'Valid Mobile Number is required.' });
      }
      if (address.length < 8) {
        return res.status(400).json({ ok: false, message: 'Complete Residential Address is required.' });
      }

      const cnicDigits = cnicNumber.replace(/\D/g, '');
      const requiresStrictCnic = kind !== 'buyer' || Boolean(cnicNumber);
      if (requiresStrictCnic && cnicDigits.length < 7) {
        return res.status(400).json({ ok: false, message: 'Valid CNIC / Identity Card Number is required.' });
      }

      const otpProofOk = body.otpVerifiedToken ? verifyOtpProofToken(body.otpVerifiedToken, phone) : false;
      if (kind === 'vehicle_seller' && !otpProofOk) {
        return res.status(400).json({ ok: false, message: 'Mobile OTP verification is mandatory for Vehicle Sellers before submission.' });
      }

      const prefix = kind === 'buyer' ? 'APP-BUY' : (kind === 'parts_seller' ? 'APP-PRT' : 'APP-VEH');
      const applicationId = String(body.applicationId || generateApplicationId(prefix));
      const record = {
        id: applicationId,
        applicationId,
        kind,
        sellerType: String(body.sellerType || 'Dealer'),
        businessName: String(body.businessName || fullName),
        fullName,
        fatherName,
        cnicMasked: maskPrivateString(cnicNumber, 5, 2),
        cnicHash: cnicNumber ? crypto.createHash('sha256').update(cnicNumber).digest('hex').slice(0, 16) : '',
        phone,
        whatsapp,
        email,
        country: String(body.country || 'PK'),
        city: String(body.city || ''),
        address,
        bankAccountMasked: body.bankAccount ? maskPrivateString(body.bankAccount, 4, 4) : '',
        interestDetails: String(body.interestDetails || ''),
        otpVerified: Boolean(otpProofOk),
        privacyConsentAt: new Date().toISOString(),
        documents: {
          cnicFront: body.cnicFront || '',
          cnicBack: body.cnicBack || '',
          vehicleRegBook: body.vehicleRegBook || '',
          ownershipCert: body.ownershipCert || '',
          transferDoc: body.transferDoc || '',
          supportingDocs: Array.isArray(body.supportingDocs) ? body.supportingDocs.slice(0, 5) : []
        },
        status: kind === 'buyer' && otpProofOk ? 'approved' : 'pending',
        verifiedBadge: kind === 'buyer' && otpProofOk,
        reviewNote: '',
        requestedDocsNote: '',
        submittedAt: new Date().toISOString()
      };

      const saved = await appendInquiryRow({
        id: `dapp-${applicationId}`,
        car_id: null,
        dealer_id: null,
        car_name: `${kind}:${applicationId}`.slice(0, 140),
        customer_name: fullName.slice(0, 120),
        customer_email: email.slice(0, 140),
        customer_phone: phone.slice(0, 60),
        type: '__DIGITAL_APP__',
        message: JSON.stringify(record),
        status: record.status
      });

      const notify = await dispatchStatusNotifications({
        applicantEmail: email,
        applicantPhone: phone,
        whatsappNumber: whatsapp,
        applicationId,
        applicantName: fullName,
        status: record.status,
        note: record.status === 'pending' ? 'Submitted for manual Admin identity & ownership verification.' : 'Buyer OTP verified.'
      });

      return res.status(saved.ok ? 200 : 500).json({
        ok: saved.ok,
        applicationId,
        status: record.status,
        otpVerified: record.otpVerified,
        notifications: notify,
        application: record
      });
    }

    if (action === 'track-status') {
      const query = String(body.query || '').trim();
      if (!query) return res.status(400).json({ ok: false, message: 'Enter an Application ID, Email, or Phone Number.' });
      const matches = await fetchDigitalApplications(query);
      return res.status(200).json({
        ok: true,
        count: matches.length,
        applications: matches.map(redactApplicationForPublic)
      });
    }

    if (action === 'admin-review') {
      const adminEmail = String(body.adminEmail || '').trim().toLowerCase();
      const adminPin = String(body.adminPin || '').trim();
      if (adminEmail !== DEFAULT_ADMIN_EMAIL || adminPin !== DEFAULT_ADMIN_PIN) {
        return res.status(403).json({ ok: false, message: 'Owner Admin authentication required.' });
      }
      const application = body.application;
      const decision = String(body.decision || '').trim(); // 'approved' | 'rejected' | 'docs_requested'
      const note = String(body.note || '').trim();
      if (!application || !decision) {
        return res.status(400).json({ ok: false, message: 'Missing application or review decision.' });
      }

      const updated = {
        ...application,
        status: decision,
        verifiedBadge: decision === 'approved',
        reviewNote: note,
        requestedDocsNote: decision === 'docs_requested' ? note : (application.requestedDocsNote || ''),
        reviewedAt: new Date().toISOString()
      };

      const saved = await appendInquiryRow({
        id: `dapp-${updated.applicationId || updated.id}`,
        car_id: null,
        dealer_id: null,
        car_name: `${updated.kind || 'app'}:${updated.applicationId || updated.id}`.slice(0, 140),
        customer_name: String(updated.fullName || updated.businessName || 'Applicant').slice(0, 120),
        customer_email: String(updated.email || '').slice(0, 140),
        customer_phone: String(updated.phone || '').slice(0, 60),
        type: '__DIGITAL_APP__',
        message: JSON.stringify(updated),
        status: decision
      });

      const notify = await dispatchStatusNotifications({
        applicantEmail: updated.email,
        applicantPhone: updated.phone,
        whatsappNumber: updated.whatsapp,
        applicationId: updated.applicationId || updated.id,
        applicantName: updated.fullName || updated.ownerName || 'Applicant',
        status: decision,
        note
      });

      return res.status(saved.ok ? 200 : 500).json({ ok: saved.ok, application: updated, notifications: notify });
    }

    if (action === 'upload-additional-docs') {
      const applicationId = String(body.applicationId || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      if (!applicationId || !email) {
        return res.status(400).json({ ok: false, message: 'Application ID and Email are required to upload follow-up documents.' });
      }
      const matches = await fetchDigitalApplications(applicationId);
      const found = matches.find(m => String(m.email || '').toLowerCase() === email);
      if (!found) {
        return res.status(404).json({ ok: false, message: 'Matching application not found for that Application ID and Email.' });
      }
      const updated = {
        ...found,
        status: 'pending',
        additionalDocsNote: String(body.note || '').trim(),
        documents: {
          ...(found.documents || {}),
          supportingDocs: [
            ...((found.documents && Array.isArray(found.documents.supportingDocs)) ? found.documents.supportingDocs : []),
            ...(Array.isArray(body.newDocs) ? body.newDocs : [])
          ].slice(0, 6)
        },
        resubmittedAt: new Date().toISOString()
      };
      const saved = await appendInquiryRow({
        id: `dapp-${applicationId}`,
        car_id: null,
        dealer_id: null,
        car_name: `${updated.kind || 'app'}:${applicationId}`.slice(0, 140),
        customer_name: String(updated.fullName || 'Applicant').slice(0, 120),
        customer_email: email.slice(0, 140),
        customer_phone: String(updated.phone || '').slice(0, 60),
        type: '__DIGITAL_APP__',
        message: JSON.stringify(updated),
        status: 'pending'
      });
      return res.status(saved.ok ? 200 : 500).json({ ok: saved.ok, application: redactApplicationForPublic(updated) });
    }

    return res.status(400).json({ ok: false, message: `Unknown action: ${action}` });
  } catch (err) {
    return res.status(500).json({ ok: false, message: err?.message || 'Applications API error' });
  }
}
