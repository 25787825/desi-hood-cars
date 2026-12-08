// Vercel Serverless API: Global 193-Country Escrow, Compliance, Real Payment Gateways & Audit Logs
import crypto from 'node:crypto';
import { GLOBAL_193_COUNTRIES, findGlobalCountry } from '../global-countries-193.js';

const DEFAULT_SUPABASE_URL = 'https://rktpglykpwxydaqrurom.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_aLujgd3kkEvwcHfkQxQKng_M7_JNsX2';
const DEFAULT_ADMIN_EMAIL = 'desihoodcars@gmail.com';
const DEFAULT_ADMIN_PIN = process.env.OWNER_ADMIN_PIN || 'AHMAD2026';

const CONFIG_ROW_ID = 'global-escrow-country-config-v1';

function getSupabaseCreds() {
  return {
    url: process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL,
    key: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || DEFAULT_SUPABASE_KEY
  };
}

function getProviderCapabilities() {
  const stripeKey = String(process.env.STRIPE_SECRET_KEY || '').trim();
  const stripeWebhook = String(process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  const escrowKey = String(process.env.ESCROW_COM_API_KEY || '').trim();
  const escrowEmail = String(process.env.ESCROW_COM_EMAIL || '').trim();
  const paypalClientId = String(process.env.PAYPAL_CLIENT_ID || '').trim();
  const paypalSecret = String(process.env.PAYPAL_CLIENT_SECRET || '').trim();
  const paypalWebhook = String(process.env.PAYPAL_WEBHOOK_ID || '').trim();

  const stripeReady = Boolean(stripeKey && stripeWebhook);
  const escrowComReady = Boolean(escrowKey && escrowEmail);
  const paypalReady = Boolean(paypalClientId && paypalSecret && paypalWebhook);

  return {
    stripe: {
      configured: stripeReady,
      liveMode: stripeKey.startsWith('sk_live_'),
      label: 'Stripe Connect (Manual-Capture Hold)',
      requiredEnv: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']
    },
    escrow_com: {
      configured: escrowComReady,
      sandbox: process.env.ESCROW_COM_SANDBOX === 'true',
      label: 'Escrow.com Multi-Party Licensed Escrow',
      requiredEnv: ['ESCROW_COM_API_KEY', 'ESCROW_COM_EMAIL']
    },
    paypal: {
      configured: paypalReady,
      sandbox: process.env.PAYPAL_SANDBOX === 'true',
      label: 'PayPal Commerce (Auth & Capture Hold)',
      requiredEnv: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_WEBHOOK_ID']
    },
    anyOnlineProviderReady: stripeReady || escrowComReady || paypalReady
  };
}

async function sbFetch(path, options = {}) {
  const { url, key } = getSupabaseCreds();
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

async function loadCountryConfigOverrides() {
  try {
    const res = await sbFetch(`inquiries?type=eq.__GLOBAL_ESCROW_CONFIG__&order=created_at.desc&limit=1&select=id,message`, { method: 'GET' });
    if (res.ok && Array.isArray(res.data) && res.data[0]?.message) {
      return JSON.parse(res.data[0].message);
    }
  } catch {}
  return { overrides: {} };
}

async function saveCountryConfigOverrides(configObj) {
  const row = {
    id: CONFIG_ROW_ID,
    car_id: null,
    dealer_id: null,
    car_name: 'Global Escrow Config (193 Countries)',
    customer_name: 'Admin Compliance Config',
    customer_email: DEFAULT_ADMIN_EMAIL,
    customer_phone: '',
    type: '__GLOBAL_ESCROW_CONFIG__',
    message: JSON.stringify(configObj),
    status: 'active'
  };
  const first = await sbFetch('inquiries', { method: 'POST', body: JSON.stringify(row) });
  if (first.ok) return first;
  return await sbFetch('inquiries', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ ...row, id: `${CONFIG_ROW_ID}--rev-${Date.now()}` })
  });
}

async function appendAuditLog(eventType, details = {}) {
  const entry = {
    id: 'audit-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex'),
    eventType,
    timestamp: new Date().toISOString(),
    ...details
  };
  await sbFetch('inquiries', {
    method: 'POST',
    body: JSON.stringify({
      id: entry.id,
      car_id: null,
      dealer_id: null,
      car_name: String(details.trackingCode || details.orderId || eventType).slice(0, 120),
      customer_name: String(details.actor || 'System').slice(0, 120),
      customer_email: String(details.email || DEFAULT_ADMIN_EMAIL).slice(0, 120),
      customer_phone: '',
      type: '__GLOBAL_AUDIT_LOG__',
      message: JSON.stringify(entry),
      status: 'recorded'
    })
  }).catch(() => null);
  return entry;
}

function getEffectiveCountryProfile(isoOrName, caps, overrides = {}) {
  const base = findGlobalCountry(isoOrName) || findGlobalCountry('PK') || GLOBAL_193_COUNTRIES[0];
  const ov = overrides[base.iso2] || {};

  const sanctioned = Boolean(base.sanctionedBlocked || ov.forceSanctionedBlocked);
  const adminEnabled = ov.enabled !== false;

  const activeProviders = (!sanctioned && adminEnabled)
    ? (base.supportedProviders || []).filter(p => Boolean(caps[p]?.configured))
    : [];

  // CRITICAL: onlineEscrowActive is true ONLY when non-sanctioned, Admin enabled,
  // AND real server credentials for a licensed supporting provider are verified present!
  const onlineEscrowActive = activeProviders.length > 0;

  return {
    ...base,
    vatPct: ov.vatPct !== undefined ? Number(ov.vatPct) : base.vatPct,
    fxRateUsd: ov.fxRateUsd !== undefined ? Number(ov.fxRateUsd) : base.fxRateUsd,
    shippingOptions: Array.isArray(ov.shippingOptions) && ov.shippingOptions.length ? ov.shippingOptions : base.shippingOptions,
    adminEnabled,
    sanctionedBlocked: sanctioned,
    activeProviders,
    onlineEscrowActive,
    codSupported: !sanctioned && adminEnabled && (base.iso2 === 'PK' || base.iso2 === 'AE' || base.iso2 === 'SA' || ov.codSupported === true),
    escrowStatusLabel: sanctioned
      ? 'Restricted / Sanctions Block (Transactions Prohibited)'
      : !adminEnabled
        ? 'Disabled by Admin Compliance Policy'
        : onlineEscrowActive
          ? `Licensed Escrow Active (${activeProviders.join(', ')})`
          : 'Escrow Provider Pending Activation — No Online Escrow Claimed'
  };
}

function calculateInternationalQuote({ itemsSubtotalUsd, buyerCountryIso, sellerCountryIso, currencyCode, shippingCarrier, paymentMode, caps, overrides }) {
  const buyerProfile = getEffectiveCountryProfile(buyerCountryIso, caps, overrides);
  const sellerProfile = getEffectiveCountryProfile(sellerCountryIso, caps, overrides);
  const subtotal = Math.max(0, Number(itemsSubtotalUsd || 0));
  const isCrossBorder = buyerProfile.iso2 !== sellerProfile.iso2;

  const shippingFeeUsd = subtotal <= 0
    ? 0
    : isCrossBorder
      ? Number((shippingCarrier && shippingCarrier.toLowerCase().includes('dhl') ? 48 : 39).toFixed(2))
      : 8.5;

  const isOnlineGateway = paymentMode === 'stripe' || paymentMode === 'escrow_com' || paymentMode === 'paypal';
  const gatewayFeeUsd = isOnlineGateway
    ? Number(((subtotal + shippingFeeUsd) * (isCrossBorder ? 0.039 : 0.029) + 0.30).toFixed(2))
    : 0;

  const targetCurrency = String(currencyCode || buyerProfile.currency || 'USD').toUpperCase();
  const targetRate = targetCurrency === buyerProfile.currency
    ? Number(buyerProfile.fxRateUsd || 1)
    : targetCurrency === 'USD'
      ? 1
      : Number(findGlobalCountry(buyerProfile.iso2)?.fxRateUsd || 1);

  const fxConversionFeeUsd = (isOnlineGateway && targetCurrency !== 'USD')
    ? Number(((subtotal + shippingFeeUsd) * 0.01).toFixed(2))
    : 0;

  const vatPct = Math.max(0, Number(buyerProfile.vatPct || 0));
  const estimatedTaxVatUsd = Number(((subtotal * vatPct) / 100).toFixed(2));
  const totalUsd = Number((subtotal + shippingFeeUsd + gatewayFeeUsd + fxConversionFeeUsd + estimatedTaxVatUsd).toFixed(2));
  const totalLocal = Number((totalUsd * (targetCurrency === 'USD' ? 1 : targetRate)).toFixed(2));

  const kycAmlRequired = totalUsd >= 1500 || buyerProfile.highRiskKycMandatory || sellerProfile.highRiskKycMandatory;
  const sanctionedBlocked = buyerProfile.sanctionedBlocked || sellerProfile.sanctionedBlocked;

  return {
    buyerCountry: buyerProfile,
    sellerCountry: sellerProfile,
    isCrossBorder,
    currency: targetCurrency,
    fxRateUsd: targetCurrency === 'USD' ? 1 : targetRate,
    itemsSubtotalUsd: Number(subtotal.toFixed(2)),
    shippingFeeUsd,
    gatewayFeeUsd,
    fxConversionFeeUsd,
    vatPct,
    estimatedTaxVatUsd,
    totalUsd,
    totalLocal,
    kycAmlRequired,
    kycThresholdUsd: 1500,
    sanctionedBlocked,
    onlineEscrowActive: buyerProfile.onlineEscrowActive && !sanctionedBlocked
  };
}

function verifyStripeSignatureHeader(rawBody, sigHeader, secret) {
  if (!rawBody || !sigHeader || !secret) return false;
  const parts = String(sigHeader).split(',').reduce((acc, kv) => {
    const [k, v] = kv.split('=');
    if (k && v) acc[k.trim()] = v.trim();
    return acc;
  }, {});
  const ts = Number(parts.t || 0);
  const v1 = parts.v1 || '';
  if (!ts || !v1) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(v1, 'utf8'));
  } catch {
    return false;
  }
}

async function readRawBody(req) {
  if (typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  return JSON.stringify(req.body || {});
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const caps = getProviderCapabilities();
  const cfgData = await loadCountryConfigOverrides();
  const overrides = cfgData?.overrides || {};

  if (req.method === 'GET') {
    const action = String(req.query?.action || 'detect-country');
    if (action === 'provider-capabilities') {
      return res.status(200).json({
        ok: true,
        countriesCount: GLOBAL_193_COUNTRIES.length,
        providers: caps,
        overridesCount: Object.keys(overrides).length
      });
    }
    if (action === 'detect-country') {
      const explicitIso = String(req.query?.country || '').trim();
      const vercelGeo = String(req.headers['x-vercel-ip-country'] || req.headers['cf-ipcountry'] || '').trim();
      const detectedIso = explicitIso || vercelGeo || 'PK';
      const profile = getEffectiveCountryProfile(detectedIso, caps, overrides);
      return res.status(200).json({
        ok: true,
        detectedSource: explicitIso ? 'user-selected' : (vercelGeo ? 'edge-geo-ip' : 'default-fallback'),
        country: profile,
        providers: caps,
        countriesCount: GLOBAL_193_COUNTRIES.length
      });
    }
    if (action === 'countries') {
      const list = GLOBAL_193_COUNTRIES.map(c => getEffectiveCountryProfile(c.iso2, caps, overrides));
      return res.status(200).json({
        ok: true,
        count: list.length,
        providers: caps,
        countries: list
      });
    }
    return res.status(400).json({ ok: false, message: `Unknown GET action: ${action}` });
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

  const action = String(body.action || req.query?.action || '').trim();

  try {
    if (action === 'calculate-quote') {
      const quote = calculateInternationalQuote({
        itemsSubtotalUsd: body.itemsSubtotalUsd,
        buyerCountryIso: body.buyerCountry || 'PK',
        sellerCountryIso: body.sellerCountry || 'PK',
        currencyCode: body.currency || 'USD',
        shippingCarrier: body.shippingCarrier || '',
        paymentMode: body.paymentMode || 'cod',
        caps,
        overrides
      });
      return res.status(200).json({ ok: true, quote, providers: caps });
    }

    if (action === 'create-escrow-session') {
      const provider = String(body.provider || '').trim();
      const buyerProfile = getEffectiveCountryProfile(body.buyerCountry, caps, overrides);
      const sellerProfile = getEffectiveCountryProfile(body.sellerCountry || 'PK', caps, overrides);

      if (buyerProfile.sanctionedBlocked || sellerProfile.sanctionedBlocked) {
        await appendAuditLog('SANCTIONS_BLOCKED_ATTEMPT', {
          buyerCountry: buyerProfile.iso2,
          sellerCountry: sellerProfile.iso2,
          email: body.customerEmail
        });
        return res.status(403).json({
          ok: false,
          code: 'SANCTIONS_BLOCKED',
          message: 'Compliance Block: International payment and escrow are prohibited in sanctioned jurisdictions.'
        });
      }

      const quote = calculateInternationalQuote({
        itemsSubtotalUsd: body.itemsSubtotalUsd,
        buyerCountryIso: buyerProfile.iso2,
        sellerCountryIso: sellerProfile.iso2,
        currencyCode: body.currency || buyerProfile.currency,
        shippingCarrier: body.shippingCarrier,
        paymentMode: provider,
        caps,
        overrides
      });

      if (quote.kycAmlRequired && (!body.kycDocumentId || String(body.kycDocumentId).trim().length < 6)) {
        return res.status(400).json({
          ok: false,
          code: 'KYC_AML_REQUIRED',
          message: `KYC / AML Compliance: Orders at or above $${quote.kycThresholdUsd} USD (or enhanced-risk jurisdictions) require a valid Passport / National ID number for AML verification.`
        });
      }

      if (!caps[provider]?.configured) {
        await appendAuditLog('UNCONFIGURED_ESCROW_BLOCKED', {
          provider,
          buyerCountry: buyerProfile.iso2,
          email: body.customerEmail
        });
        return res.status(400).json({
          ok: false,
          code: 'PROVIDER_NOT_ACTIVE',
          providerConfigured: false,
          message: `Licensed escrow provider "${provider}" is not activated in server configuration (${(caps[provider]?.requiredEnv || []).join(', ')} missing). Desi Hood Cars does NOT simulate escrow or fake payments.`
        });
      }

      if (!buyerProfile.onlineEscrowActive || !buyerProfile.activeProviders.includes(provider)) {
        return res.status(400).json({
          ok: false,
          code: 'COUNTRY_PROVIDER_UNSUPPORTED',
          message: `Escrow provider "${provider}" is not activated or legally permitted for ${buyerProfile.name} (${buyerProfile.iso2}).`
        });
      }

      const origin = String(body.returnOrigin || 'https://desi-hood-cars.vercel.app').replace(/\/+$/, '');
      const trackingCode = String(body.trackingCode || 'DHC-TRK-' + Math.floor(100000 + Math.random() * 900000));
      const orderId = String(body.orderId || 'pord-' + Date.now());

      if (provider === 'stripe') {
        const stripeParams = new URLSearchParams();
        stripeParams.set('mode', 'payment');
        stripeParams.set('success_url', `${origin}/spare-parts?escrow_session={CHECKOUT_SESSION_ID}&tracking=${encodeURIComponent(trackingCode)}`);
        stripeParams.set('cancel_url', `${origin}/spare-parts?escrow_cancelled=${encodeURIComponent(trackingCode)}`);
        stripeParams.set('customer_email', String(body.customerEmail || ''));
        stripeParams.set('payment_intent_data[capture_method]', 'manual');
        stripeParams.set('payment_intent_data[transfer_group]', trackingCode);
        stripeParams.set('payment_intent_data[metadata][orderId]', orderId);
        stripeParams.set('payment_intent_data[metadata][trackingCode]', trackingCode);
        stripeParams.set('payment_intent_data[metadata][buyerCountry]', buyerProfile.iso2);
        stripeParams.set('line_items[0][quantity]', '1');
        stripeParams.set('line_items[0][price_data][currency]', 'usd');
        stripeParams.set('line_items[0][price_data][unit_amount]', String(Math.round(quote.totalUsd * 100)));
        stripeParams.set('line_items[0][price_data][product_data][name]', `Desi Hood Cars Spare Parts (${trackingCode})`);
        stripeParams.set('line_items[0][price_data][product_data][description]', `Authorized Hold Escrow until buyer confirms delivery (${buyerProfile.name})`);

        const sRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: stripeParams.toString()
        });
        const sData = await sRes.json().catch(() => ({}));
        if (!sRes.ok || !sData.url) {
          return res.status(502).json({ ok: false, message: sData?.error?.message || 'Stripe checkout creation failed.' });
        }

        await appendAuditLog('STRIPE_CHECKOUT_SESSION_CREATED', {
          orderId,
          trackingCode,
          provider: 'stripe',
          providerSessionId: sData.id,
          totalUsd: quote.totalUsd,
          buyerCountry: buyerProfile.iso2,
          email: body.customerEmail
        });

        return res.status(200).json({
          ok: true,
          provider: 'stripe',
          orderId,
          trackingCode,
          providerSessionId: sData.id,
          checkoutUrl: sData.url,
          quote
        });
      }

      if (provider === 'escrow_com') {
        const baseEscrowUrl = process.env.ESCROW_COM_SANDBOX === 'true'
          ? 'https://api.escrow-sandbox.com/2017-09-01/transaction'
          : 'https://api.escrow.com/2017-09-01/transaction';
        const authBasic = Buffer.from(`${process.env.ESCROW_COM_EMAIL}:${process.env.ESCROW_COM_API_KEY}`).toString('base64');
        const eRes = await fetch(baseEscrowUrl, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authBasic}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            currency: 'usd',
            description: `Desi Hood Cars Verified Spare Parts (${trackingCode})`,
            parties: [
              { role: 'buyer', customer: String(body.customerEmail || 'me') },
              { role: 'seller', customer: String(body.sellerEmail || 'me') },
              { role: 'broker', customer: 'me' }
            ],
            items: [
              {
                title: String(body.itemSummary || `Spare Parts ${trackingCode}`).slice(0, 120),
                description: `Automotive Spare Parts via ${body.shippingCarrier || 'Tracked Courier'}`,
                type: 'general_merchandise',
                inspection_period: 259200,
                quantity: 1,
                schedule: [{ amount: quote.totalUsd, payer_customer: String(body.customerEmail || 'me'), beneficiary_customer: String(body.sellerEmail || 'me') }]
              }
            ]
          })
        });
        const eData = await eRes.json().catch(() => ({}));
        if (!eRes.ok || !eData.id) {
          return res.status(502).json({ ok: false, message: eData?.error || 'Escrow.com transaction creation failed.' });
        }
        await appendAuditLog('ESCROW_COM_TRANSACTION_CREATED', {
          orderId,
          trackingCode,
          provider: 'escrow_com',
          providerTransactionId: String(eData.id),
          totalUsd: quote.totalUsd,
          buyerCountry: buyerProfile.iso2,
          email: body.customerEmail
        });
        return res.status(200).json({
          ok: true,
          provider: 'escrow_com',
          orderId,
          trackingCode,
          providerTransactionId: String(eData.id),
          checkoutUrl: eData.landing_page || '',
          quote
        });
      }

      if (provider === 'paypal') {
        const paypalBase = process.env.PAYPAL_SANDBOX === 'true' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
        const basic = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
        const tokRes = await fetch(`${paypalBase}/v1/oauth2/token`, {
          method: 'POST',
          headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'grant_type=client_credentials'
        });
        const tokData = await tokRes.json().catch(() => ({}));
        if (!tokRes.ok || !tokData.access_token) {
          return res.status(502).json({ ok: false, message: 'PayPal authentication failed.' });
        }
        const ordRes = await fetch(`${paypalBase}/v2/checkout/orders`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokData.access_token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            intent: 'AUTHORIZE',
            purchase_units: [{
              reference_id: trackingCode,
              amount: { currency_code: 'USD', value: quote.totalUsd.toFixed(2) }
            }],
            application_context: {
              return_url: `${origin}/spare-parts?paypal_approved=${encodeURIComponent(trackingCode)}`,
              cancel_url: `${origin}/spare-parts?escrow_cancelled=${encodeURIComponent(trackingCode)}`
            }
          })
        });
        const ordData = await ordRes.json().catch(() => ({}));
        const approveLink = Array.isArray(ordData.links) ? ordData.links.find(l => l.rel === 'approve')?.href : '';
        if (!ordRes.ok || !approveLink) {
          return res.status(502).json({ ok: false, message: ordData?.message || 'PayPal order authorization setup failed.' });
        }
        await appendAuditLog('PAYPAL_AUTH_ORDER_CREATED', {
          orderId,
          trackingCode,
          provider: 'paypal',
          providerTransactionId: ordData.id,
          totalUsd: quote.totalUsd,
          buyerCountry: buyerProfile.iso2,
          email: body.customerEmail
        });
        return res.status(200).json({
          ok: true,
          provider: 'paypal',
          orderId,
          trackingCode,
          providerTransactionId: ordData.id,
          checkoutUrl: approveLink,
          quote
        });
      }
    }

    if (action === 'stripe-webhook') {
      const sig = req.headers['stripe-signature'] || '';
      const rawBody = await readRawBody(req);
      if (!process.env.STRIPE_WEBHOOK_SECRET || !verifyStripeSignatureHeader(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET)) {
        await appendAuditLog('STRIPE_WEBHOOK_REJECTED_SIGNATURE', { actor: 'WebhookVerifier' });
        return res.status(400).json({ ok: false, message: 'Invalid Stripe webhook signature.' });
      }
      const event = typeof req.body === 'object' ? req.body : JSON.parse(rawBody);
      await appendAuditLog('STRIPE_WEBHOOK_VERIFIED', {
        stripeEventType: event.type,
        stripeEventId: event.id,
        trackingCode: event.data?.object?.metadata?.trackingCode || ''
      });
      return res.status(200).json({ ok: true, received: true });
    }

    if (action === 'release-escrow' || action === 'refund-order') {
      const order = body.order || {};
      const provider = String(order.paymentProvider || '').trim();
      const txId = String(order.providerTransactionId || '').trim();

      // Strictly refuse releasing or refunding an unverified payment as proof of escrow
      if (!provider || !txId || provider === 'cod' || provider === 'direct_request') {
        return res.status(400).json({
          ok: false,
          code: 'NO_VERIFIED_PROVIDER_TX',
          message: 'No licensed payment gateway transaction ID exists on this order. Desi Hood Cars refuses to mark unverified/manual database entries as released escrow.'
        });
      }

      if (provider === 'stripe' && caps.stripe.configured) {
        const endpoint = action === 'release-escrow'
          ? `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(txId)}/capture`
          : 'https://api.stripe.com/v1/refunds';
        const form = new URLSearchParams();
        if (action === 'refund-order') form.set('payment_intent', txId);

        const sRes = await fetch(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString()
        });
        const sData = await sRes.json().catch(() => ({}));
        if (!sRes.ok) {
          return res.status(502).json({ ok: false, message: sData?.error?.message || 'Stripe API call failed.' });
        }
        await appendAuditLog(action === 'release-escrow' ? 'STRIPE_FUNDS_CAPTURED_RELEASED' : 'STRIPE_REFUND_EXECUTED', {
          orderId: order.id,
          trackingCode: order.trackingCode,
          providerTxId: txId,
          resultId: sData.id
        });
        return res.status(200).json({ ok: true, providerResult: sData });
      }

      return res.status(400).json({ ok: false, message: `Provider "${provider}" is not active in server environment to execute ${action}.` });
    }

    if (action === 'save-country-config') {
      const adminPin = String(body.adminPin || '').trim();
      const adminEmail = String(body.adminEmail || '').trim().toLowerCase();
      if (adminEmail !== DEFAULT_ADMIN_EMAIL || adminPin !== DEFAULT_ADMIN_PIN) {
        return res.status(403).json({ ok: false, message: 'Admin authentication required to modify 193-country configuration.' });
      }
      const iso2 = String(body.iso2 || '').toUpperCase();
      const target = findGlobalCountry(iso2);
      if (!target) {
        return res.status(400).json({ ok: false, message: 'Invalid ISO-2 country code.' });
      }
      const nextOverrides = { ...(cfgData.overrides || {}) };
      nextOverrides[target.iso2] = {
        enabled: body.enabled !== false,
        vatPct: body.vatPct !== undefined ? Number(body.vatPct) : target.vatPct,
        fxRateUsd: body.fxRateUsd !== undefined ? Number(body.fxRateUsd) : target.fxRateUsd,
        codSupported: Boolean(body.codSupported),
        forceSanctionedBlocked: Boolean(body.forceSanctionedBlocked),
        shippingOptions: Array.isArray(body.shippingOptions) ? body.shippingOptions : target.shippingOptions,
        updatedAt: new Date().toISOString()
      };
      await saveCountryConfigOverrides({ overrides: nextOverrides });
      await appendAuditLog('ADMIN_COUNTRY_CONFIG_UPDATED', {
        actor: 'Owner Admin',
        iso2: target.iso2,
        countryName: target.name,
        enabled: nextOverrides[target.iso2].enabled
      });
      return res.status(200).json({ ok: true, overrides: nextOverrides });
    }

    if (action === 'record-audit') {
      const entry = await appendAuditLog(String(body.eventType || 'MARKETPLACE_EVENT'), body.details || {});
      return res.status(200).json({ ok: true, entry });
    }

    return res.status(400).json({ ok: false, message: `Unsupported action: ${action}` });
  } catch (err) {
    console.error('/api/global-escrow error:', err);
    return res.status(500).json({ ok: false, message: err?.message || 'Global escrow API error' });
  }
}
