/**
 * Desi Hood Cars — Car & SUV Spare Parts Marketplace Engine
 * Verified Official Sellers (CNIC + Mobile OTP + Business Docs + Admin Approval),
 * Cart & Express Buy Now, Escrow Payment Hold, Delivery Tracking, Refunds & Fraud Protection
 */

const PARTS_CART_KEY = 'dhc_parts_cart_v1';
const PARTS_SELLER_JWT_KEY = 'dhc_parts_seller_jwt_v1';
const PARTS_SELLER_SESSION_KEY = 'dhc_parts_seller_session_v1';

let partsMarketState = {
  showcaseMode: 'all', // 'all' | 'featured' | 'recent' | 'sellers'
  cart: [],
  otpPhone: '',
  otpChallengeToken: '',
  otpVerifiedPhone: '',
  otpVerifiedProof: '',
  shopPhotoData: '',
  docPhotoData: '',
  authDocPhotoData: '',
  partUploadPhotos: [],
  sellerPortalTab: 'inventory', // 'inventory' | 'orders' | 'profile'
  adminSubTab: 'sellers', // 'sellers' | 'listings' | 'orders' | 'reports'
  currentSeller: null,
  sellerToken: '',
  activeCheckoutMode: 'cart', // 'cart' | 'buy-now'
  buyNowPartId: null,
  selectedGlobalCountryIso: '',
  globalCaps: null,
  lastQuote: null,
  adminCountrySearch: '',
  adminCountryRegion: 'ALL'
};

// ==========================================
// HELPERS & SECURITY
// ==========================================
function partsEsc(str = '') {
  if (typeof escapeHtml === 'function') return escapeHtml(str);
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getPartSellersPool() {
  if (typeof appState !== 'undefined' && Array.isArray(appState.partSellers) && appState.partSellers.length) {
    return appState.partSellers;
  }
  return typeof INITIAL_PART_SELLERS !== 'undefined' ? INITIAL_PART_SELLERS : [];
}

function getPartSellerById(sellerId) {
  return getPartSellersPool().find(s => s.id === sellerId) || null;
}

function isSellerOfficiallyVerified(partOrSellerId) {
  if (!partOrSellerId) return false;
  if (typeof partOrSellerId === 'object') {
    const seller = getPartSellerById(partOrSellerId.sellerId);
    if (seller) return seller.status === 'approved' && Boolean(seller.officialBadge);
    return Boolean(partOrSellerId.verifiedSeller);
  }
  const seller = getPartSellerById(partOrSellerId);
  return Boolean(seller && seller.status === 'approved' && seller.officialBadge);
}

function getPartStock(part) {
  if (!part) return 0;
  return Number(part.inStock !== undefined ? part.inStock : (part.stock !== undefined ? part.stock : 0));
}

function maskCnic(val = '') {
  const s = String(val || '').trim();
  if (s.length <= 4) return s;
  return `${s.slice(0, 5)}••••${s.slice(-2)}`;
}

async function compressPartsFileToDataUri(file, maxWidth = 860, quality = 0.72) {
  if (!file) return '';
  if (typeof compressImageForFallback === 'function') {
    const out = await compressImageForFallback(file, maxWidth, quality);
    if (out) return out;
  }
  return await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

async function callSparePartsApi(payload) {
  try {
    const res = await fetch('/api/spare-parts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        ...payload,
        localSellers: getPartSellersPool()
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

function initSparePartsMarketplaceState() {
  if (typeof appState === 'undefined') return;
  if (!Array.isArray(appState.partSellers) || !appState.partSellers.length) {
    try {
      const raw = localStorage.getItem('dhc_part_sellers_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      const defaults = typeof INITIAL_PART_SELLERS !== 'undefined' ? INITIAL_PART_SELLERS : [];
      const ids = new Set(parsed.map(s => s.id));
      appState.partSellers = [...parsed, ...defaults.filter(d => !ids.has(d.id))];
    } catch {
      appState.partSellers = typeof INITIAL_PART_SELLERS !== 'undefined' ? [...INITIAL_PART_SELLERS] : [];
    }
  }
  if (!Array.isArray(appState.partReports)) {
    try {
      appState.partReports = JSON.parse(localStorage.getItem('dhc_part_reports_v1') || '[]');
    } catch {
      appState.partReports = [];
    }
  }
  if (!Array.isArray(appState.partReviews)) {
    try {
      appState.partReviews = JSON.parse(localStorage.getItem('dhc_part_reviews_v1') || '[]');
    } catch {
      appState.partReviews = [];
    }
  }
  try {
    partsMarketState.cart = JSON.parse(localStorage.getItem(PARTS_CART_KEY) || '[]');
  } catch {
    partsMarketState.cart = [];
  }
  loadPartsSellerSession();
  updateCartBadgeCount();
  if (!partsMarketState.selectedGlobalCountryIso) {
    try {
      const savedIso = localStorage.getItem('dhc_global_country_iso');
      if (savedIso) partsMarketState.selectedGlobalCountryIso = savedIso;
    } catch {}
  }
}

function persistPartsMarketplaceLocalState() {
  try {
    if (typeof appState !== 'undefined') {
      localStorage.setItem('dhc_part_sellers_v1', JSON.stringify(appState.partSellers || []));
      localStorage.setItem('dhc_part_reports_v1', JSON.stringify(appState.partReports || []));
      localStorage.setItem('dhc_part_reviews_v1', JSON.stringify(appState.partReviews || []));
    }
    localStorage.setItem(PARTS_CART_KEY, JSON.stringify(partsMarketState.cart || []));
  } catch {
    // ignore storage quota
  }
  if (typeof saveAllState === 'function') saveAllState();
}

// ==========================================
// SELLER SESSION AUTH (APPROVED OFFICIAL SELLERS ONLY)
// ==========================================
function loadPartsSellerSession() {
  try {
    const token = localStorage.getItem(PARTS_SELLER_JWT_KEY) || '';
    const raw = localStorage.getItem(PARTS_SELLER_SESSION_KEY);
    const seller = raw ? JSON.parse(raw) : null;
    if (token && seller && seller.id) {
      const live = getPartSellerById(seller.id) || seller;
      if (live.status === 'approved' && live.officialBadge) {
        partsMarketState.token = token;
        partsMarketState.currentSeller = live;
        return live;
      }
    }
  } catch {
    // ignore
  }
  partsMarketState.token = '';
  partsMarketState.currentSeller = null;
  return null;
}

function savePartsSellerSession(token, seller) {
  partsMarketState.token = token || '';
  partsMarketState.currentSeller = seller || null;
  try {
    if (token && seller) {
      localStorage.setItem(PARTS_SELLER_JWT_KEY, token);
      localStorage.setItem(PARTS_SELLER_SESSION_KEY, JSON.stringify(seller));
    } else {
      localStorage.removeItem(PARTS_SELLER_JWT_KEY);
      localStorage.removeItem(PARTS_SELLER_SESSION_KEY);
    }
  } catch {}
}

function isOfficialPartsSellerAllowed() {
  const seller = partsMarketState.currentSeller || loadPartsSellerSession();
  return Boolean(seller && seller.status === 'approved' && seller.officialBadge);
}

// ==========================================
// SPARE PARTS STORE VIEW, FILTERS & SMART SEARCH
// ==========================================
async function initGlobalEscrowCoverage(explicitIso = '') {
  try {
    const query = explicitIso ? `&country=${encodeURIComponent(explicitIso)}` : '';
    const res = await fetch(`/api/global-escrow?action=detect-country${query}`, { headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
      partsMarketState.globalCaps = data.providers || null;
      if (typeof appState !== 'undefined') appState.globalServerCapabilities = data.providers || null;
      if (data.country?.iso2) {
        partsMarketState.selectedGlobalCountryIso = data.country.iso2;
        try { localStorage.setItem('dhc_global_country_iso', data.country.iso2); } catch {}
      }
      renderGlobalPartsMarketplaceBar();
      renderSpareParts();
      if (typeof renderAdminPartsHub === 'function' && appState?.isOwnerAuthenticated) renderAdminPartsHub();
      return data;
    }
  } catch {}
  renderGlobalPartsMarketplaceBar();
  return null;
}

function getSelectedGlobalCountryProfile() {
  const fallbackIso = partsMarketState.selectedGlobalCountryIso || (typeof appState !== 'undefined' && appState.currentCountry && appState.currentCountry !== 'ALL' ? appState.currentCountry : 'PK');
  const base = (typeof findGlobalCountry === 'function' && findGlobalCountry(fallbackIso))
    || (typeof GLOBAL_193_COUNTRIES !== 'undefined' && GLOBAL_193_COUNTRIES[0])
    || { iso2: 'PK', name: 'Pakistan', region: 'Asia', currency: 'PKR', symbol: 'Rs ', fxRateUsd: 278, vatPct: 18, shippingOptions: ['DHL Express Worldwide'], paymentRails: ['Cash on Delivery'], supportedProviders: [], sanctionedBlocked: false, complianceNote: '' };
  const overrides = (typeof appState !== 'undefined' && appState.globalCountryOverrides) || {};
  const ov = overrides[base.iso2] || {};
  const caps = partsMarketState.globalCaps || (typeof appState !== 'undefined' && appState.globalServerCapabilities) || {};
  const sanctioned = Boolean(base.sanctionedBlocked || ov.forceSanctionedBlocked);
  const adminEnabled = ov.enabled !== false;
  const activeProviders = (!sanctioned && adminEnabled)
    ? (base.supportedProviders || []).filter(p => Boolean(caps[p]?.configured))
    : [];
  return {
    ...base,
    vatPct: ov.vatPct !== undefined ? Number(ov.vatPct) : base.vatPct,
    fxRateUsd: ov.fxRateUsd !== undefined ? Number(ov.fxRateUsd) : base.fxRateUsd,
    shippingOptions: Array.isArray(ov.shippingOptions) && ov.shippingOptions.length ? ov.shippingOptions : base.shippingOptions,
    adminEnabled,
    sanctionedBlocked: sanctioned,
    activeProviders,
    onlineEscrowActive: activeProviders.length > 0,
    codSupported: !sanctioned && adminEnabled && (base.iso2 === 'PK' || base.iso2 === 'AE' || base.iso2 === 'SA' || ov.codSupported === true)
  };
}

function getPartProtectionSummary(part) {
  const buyerProfile = getSelectedGlobalCountryProfile();
  const sellerProfile = (typeof findGlobalCountry === 'function' && findGlobalCountry(part?.country || 'PK')) || buyerProfile;
  const bothReady = buyerProfile.onlineEscrowActive && !sellerProfile.sanctionedBlocked && !buyerProfile.sanctionedBlocked;
  if (buyerProfile.sanctionedBlocked || sellerProfile.sanctionedBlocked) {
    return {
      escrowActive: false,
      label: 'Restricted Region',
      subLabel: 'Sanctions / Legal Block',
      badgeClass: 'text-rose-300'
    };
  }
  if (bothReady) {
    return {
      escrowActive: true,
      label: `Escrow Verified (${buyerProfile.activeProviders[0]})`,
      subLabel: 'Licensed Hold + Delivery Verification',
      badgeClass: 'text-emerald-300'
    };
  }
  return {
    escrowActive: false,
    label: 'Direct / COD Protection',
    subLabel: 'Escrow Pending Provider Activation',
    badgeClass: 'text-amber-300'
  };
}

function populateGlobalCountrySelects(selectId, selectedIso = '') {
  const el = document.getElementById(selectId);
  if (!el || typeof GLOBAL_193_COUNTRIES === 'undefined') return;
  const sorted = [...GLOBAL_193_COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));
  el.innerHTML = sorted.map(c =>
    `<option value="${partsEsc(c.iso2)}" ${c.iso2 === selectedIso ? 'selected' : ''}>${partsEsc(c.name)} (${partsEsc(c.currency)} - ${partsEsc(c.region)})</option>`
  ).join('');
}

function handleGlobalCountryBarChange(iso2) {
  const profile = (typeof findGlobalCountry === 'function' && findGlobalCountry(iso2)) || null;
  if (!profile) return;
  partsMarketState.selectedGlobalCountryIso = profile.iso2;
  try { localStorage.setItem('dhc_global_country_iso', profile.iso2); } catch {}
  if (typeof changeGlobalCurrency === 'function') {
    changeGlobalCurrency(profile.currency);
  }
  renderGlobalPartsMarketplaceBar();
  renderSpareParts();
}

function renderGlobalPartsMarketplaceBar() {
  const bar = document.getElementById('parts-global-193-bar');
  if (!bar) return;
  const profile = getSelectedGlobalCountryProfile();
  populateGlobalCountrySelects('parts-global-country-select', profile.iso2);

  const curBadge = document.getElementById('parts-global-currency-badge');
  const shipBadge = document.getElementById('parts-global-shipping-badge');
  const escrowBadge = document.getElementById('parts-global-escrow-badge');
  const noteEl = document.getElementById('parts-global-compliance-note');

  if (curBadge) curBadge.textContent = `${profile.currency} (1 USD = ${profile.fxRateUsd} ${profile.currency})`;
  if (shipBadge) shipBadge.textContent = (profile.shippingOptions || []).slice(0, 2).join(' / ');
  if (escrowBadge) {
    if (profile.sanctionedBlocked) {
      escrowBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-rose-500/20 text-rose-300 border border-rose-500/40';
      escrowBadge.textContent = 'Sanctions Restricted (Transactions Blocked)';
    } else if (!profile.adminEnabled) {
      escrowBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-slate-800 text-slate-300 border border-slate-700';
      escrowBadge.textContent = 'Disabled by Admin Compliance';
    } else if (profile.onlineEscrowActive) {
      escrowBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
      escrowBadge.textContent = `Escrow Verified (${profile.activeProviders.join(', ')})`;
    } else {
      escrowBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40';
      escrowBadge.textContent = 'Gateway Activation Pending (COD / Direct Order Only)';
    }
  }
  if (noteEl) {
    noteEl.textContent = `193 UN Countries Directory • Selected: ${profile.name} (${profile.iso2}) — ${profile.complianceNote}`;
  }
}

function setPartsShowcaseMode(mode) {
  partsMarketState.showcaseMode = mode || 'all';
  ['all', 'featured', 'recent', 'sellers'].forEach(key => {
    const btn = document.getElementById(`parts-showcase-${key}`);
    if (!btn) return;
    const active = key === partsMarketState.showcaseMode;
    btn.className = active
      ? 'px-3.5 py-2 rounded-xl text-xs font-extrabold bg-amber-500 text-slate-950 shadow-md transition-colors'
      : 'px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 text-slate-300 border border-slate-800 hover:border-amber-500/40 transition-colors';
  });
  renderSpareParts();
}

function populateSparePartsFilterOptions() {
  const parts = Array.isArray(appState?.parts) ? appState.parts : [];
  const makeSel = document.getElementById('parts-filter-make');
  if (makeSel) {
    const prev = makeSel.value;
    const makes = [...new Set(parts.map(p => p.make).filter(Boolean))].sort();
    makeSel.innerHTML = '<option value="all">All Makes</option>' +
      makes.map(m => `<option value="${partsEsc(m)}">${partsEsc(m)}</option>`).join('');
    if (prev && makes.includes(prev)) makeSel.value = prev;
  }
  const locSel = document.getElementById('parts-filter-location');
  if (locSel) {
    const prev = locSel.value;
    const cities = [...new Set(parts.map(p => p.city).filter(Boolean))].sort();
    locSel.innerHTML = '<option value="all">All Locations</option>' +
      cities.map(c => `<option value="${partsEsc(c)}">${partsEsc(c)}</option>`).join('');
    if (prev && cities.includes(prev)) locSel.value = prev;
  }
}

function renderPartsSearchSuggestions() {
  const input = document.getElementById('parts-keyword-search');
  const box = document.getElementById('parts-search-suggestions');
  if (!input || !box) return;
  const q = input.value.trim().toLowerCase();
  if (!q || q.length < 2) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  const matches = (appState.parts || []).filter(p => {
    if (p.moderationStatus === 'rejected' || p.moderationStatus === 'flagged') return false;
    const hay = `${p.name} ${p.make || ''} ${p.model || ''} ${p.partNumber || ''} ${p.category} ${p.compatibility || ''}`.toLowerCase();
    return hay.includes(q);
  }).slice(0, 6);

  if (!matches.length) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = matches.map(p => `
    <button type="button" onclick="selectPartSuggestion('${partsEsc(p.id)}')" class="w-full text-left px-3.5 py-2.5 hover:bg-slate-800/90 flex items-center justify-between gap-3 border-b border-slate-800/70 last:border-b-0 transition-colors">
      <div class="flex items-center space-x-2.5 min-w-0">
        <img src="${partsEsc(p.image)}" alt="" class="w-9 h-7 rounded object-cover border border-slate-700 shrink-0">
        <div class="min-w-0">
          <div class="text-xs font-bold text-white truncate">${partsEsc(p.name)}</div>
          <div class="text-[10px] text-slate-400 truncate">${partsEsc(p.make || '')} ${partsEsc(p.model || '')} &bull; ${partsEsc(p.condition)}</div>
        </div>
      </div>
      <span class="text-xs font-extrabold text-amber-400 font-mono shrink-0">${formatCurrency(p.price)}</span>
    </button>
  `).join('');
}

function selectPartSuggestion(partId) {
  const box = document.getElementById('parts-search-suggestions');
  if (box) box.classList.add('hidden');
  openPartDetailModal(partId);
}

function resetSparePartsFilters() {
  const ids = [
    ['parts-keyword-search', ''],
    ['parts-filter-vehicle', 'all'],
    ['parts-filter-condition', 'all'],
    ['parts-filter-make', 'all'],
    ['parts-filter-model', ''],
    ['parts-filter-year', ''],
    ['parts-filter-min-price', ''],
    ['parts-filter-max-price', ''],
    ['parts-filter-location', 'all']
  ];
  ids.forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  });
  const verChk = document.getElementById('parts-filter-verified-only');
  if (verChk) verChk.checked = false;
  if (typeof filterPartsByCategory === 'function') {
    filterPartsByCategory('all');
  } else {
    renderSpareParts();
  }
}

function renderSpareParts() {
  initSparePartsMarketplaceState();
  populateSparePartsFilterOptions();
  renderGlobalPartsMarketplaceBar();
  if (!partsMarketState.globalCaps && !partsMarketState._capsRequested) {
    partsMarketState._capsRequested = true;
    initGlobalEscrowCoverage(partsMarketState.selectedGlobalCountryIso || '');
  }

  const container = document.getElementById('spare-parts-grid');
  const sellersGrid = document.getElementById('spare-parts-sellers-grid');
  const countEl = document.getElementById('spare-parts-results-count');
  if (!container) return;

  // Toggle Verified Official Sellers Directory view
  if (partsMarketState.showcaseMode === 'sellers') {
    container.classList.add('hidden');
    if (sellersGrid) {
      sellersGrid.classList.remove('hidden');
      renderVerifiedPartSellersDirectory();
    }
    return;
  }
  container.classList.remove('hidden');
  if (sellersGrid) sellersGrid.classList.add('hidden');

  const keyword = (document.getElementById('parts-keyword-search')?.value || '').toLowerCase().trim();
  const category = appState.activePartsCategory || 'all';
  const vehicleFilter = document.getElementById('parts-filter-vehicle')?.value || 'all';
  const condFilter = document.getElementById('parts-filter-condition')?.value || 'all';
  const makeFilter = document.getElementById('parts-filter-make')?.value || 'all';
  const modelFilter = (document.getElementById('parts-filter-model')?.value || '').toLowerCase().trim();
  const yearRaw = (document.getElementById('parts-filter-year')?.value || '').trim();
  const yearFilter = yearRaw ? parseInt(yearRaw, 10) : null;
  const locFilter = document.getElementById('parts-filter-location')?.value || 'all';
  const verifiedOnly = Boolean(document.getElementById('parts-filter-verified-only')?.checked);

  const cur = (typeof CURRENCIES !== 'undefined' && CURRENCIES[appState.currentCurrency]) || { rate: 1 };
  const rate = cur.rate || 1;
  const minRaw = document.getElementById('parts-filter-min-price')?.value.trim() || '';
  const maxRaw = document.getElementById('parts-filter-max-price')?.value.trim() || '';
  const minUsd = minRaw !== '' ? parseFloat(minRaw) / rate : null;
  const maxUsd = maxRaw !== '' ? parseFloat(maxRaw) / rate : null;
  const country = appState.currentCountry || 'ALL';

  let filtered = (appState.parts || []).filter(part => {
    const seller = getPartSellerById(part.sellerId);
    if (seller && (seller.status === 'suspended' || seller.status === 'rejected')) return false;
    if (part.moderationStatus === 'flagged' || part.moderationStatus === 'rejected') return false;
    if (country !== 'ALL' && (part.country || 'US') !== country) return false;
    if (category !== 'all') {
      const catLower = String(category).toLowerCase();
      const pCat = String(part.category || '').toLowerCase();
      const pText = `${pCat} ${part.name || ''} ${part.description || ''}`.toLowerCase();
      if (catLower.includes('accessories')) {
        if (!pText.includes('accessor') && !pText.includes('interior')) return false;
      } else if (pCat !== catLower) {
        return false;
      }
    }
    if (partsMarketState.showcaseMode === 'featured' && !part.featured) return false;
    if (vehicleFilter !== 'all') {
      const vt = String(part.vehicleType || 'Car & SUV').toLowerCase();
      if (vehicleFilter === 'SUV / 4x4' && !vt.includes('suv') && !vt.includes('4x4')) return false;
      if (vehicleFilter === 'Car' && vt === 'suv / 4x4') return false;
    }
    if (condFilter !== 'all') {
      const pc = String(part.condition || '').toLowerCase();
      if (condFilter === 'Genuine OEM' && !pc.includes('genuine') && !pc.includes('oem')) return false;
      else if (condFilter === 'Brand New' && !pc.includes('brand new')) return false;
      else if (condFilter === 'New Aftermarket' && !pc.includes('aftermarket')) return false;
      else if (condFilter === 'Used Tested' && !pc.includes('used') && !pc.includes('kabuli') && !pc.includes('refurbished')) return false;
    }
    if (makeFilter !== 'all' && String(part.make || '').toLowerCase() !== makeFilter.toLowerCase()) return false;
    if (modelFilter) {
      const modelHay = `${part.model || ''} ${part.compatibility || ''} ${part.name || ''}`.toLowerCase();
      if (!modelHay.includes(modelFilter)) return false;
    }
    if (yearFilter && !isNaN(yearFilter)) {
      const yFrom = Number(part.yearFrom || 1990);
      const yTo = Number(part.yearTo || 2027);
      if (yearFilter < yFrom || yearFilter > yTo) return false;
    }
    if (minUsd !== null && !isNaN(minUsd) && Number(part.price) < minUsd) return false;
    if (maxUsd !== null && !isNaN(maxUsd) && Number(part.price) > maxUsd) return false;
    if (locFilter !== 'all' && String(part.city || '').toLowerCase() !== locFilter.toLowerCase()) return false;
    if (verifiedOnly && !isSellerOfficiallyVerified(part)) return false;

    if (keyword) {
      const text = `${part.name} ${part.category} ${part.make || ''} ${part.model || ''} ${part.compatibility} ${part.partNumber} ${part.sellerName} ${part.city || ''} ${part.description}`.toLowerCase();
      if (!text.includes(keyword)) return false;
    }
    return true;
  });

  if (partsMarketState.showcaseMode === 'recent') {
    filtered.sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
  } else {
    filtered.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
  }

  if (countEl) {
    countEl.textContent = `Showing ${filtered.length} verified Car & SUV spare parts`;
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-12 text-center text-slate-400 glass-panel rounded-2xl border border-slate-800">
        <i data-lucide="wrench" class="w-10 h-10 mx-auto mb-2 text-slate-600"></i>
        <h4 class="text-white font-bold">No spare parts match your filters</h4>
        <p class="text-xs text-slate-500 mt-1">Adjust vehicle make, model, condition, or click Reset Filters below.</p>
        <button onclick="resetSparePartsFilters()" class="mt-4 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs">Reset All Parts Filters</button>
      </div>
    `;
    if (typeof lucide !== 'undefined') lucide.createIcons();
    return;
  }

  container.innerHTML = filtered.map(part => {
    const stock = getPartStock(part);
    const verified = isSellerOfficiallyVerified(part);
    const seller = getPartSellerById(part.sellerId);
    const displayCity = part.city || seller?.city || '';
    return `
      <div class="glass-card rounded-2xl overflow-hidden flex flex-col justify-between border ${part.featured ? 'border-amber-500/40' : 'border-slate-800'} group">
        <div>
          <div onclick="openPartDetailModal('${partsEsc(part.id)}')" class="relative h-48 bg-slate-950 overflow-hidden car-image-container cursor-pointer">
            <img src="${partsEsc(part.image)}" alt="${partsEsc(part.name)}" class="w-full h-full object-cover">
            <div class="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent"></div>
            <div class="absolute top-2.5 left-2.5 flex flex-wrap gap-1">
              <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900/90 text-amber-400 border border-slate-700">${partsEsc(part.condition)}</span>
              ${part.vehicleType ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/40">${partsEsc(part.vehicleType)}</span>` : ''}
            </div>
            <span class="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md text-[10px] font-bold ${stock > 0 ? 'bg-emerald-500/90 text-slate-950' : 'bg-rose-600 text-white'}">
              ${stock > 0 ? `${stock} in Stock` : 'Out of Stock'}
            </span>
            ${verified ? `
              <span class="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-950/90 text-emerald-300 border border-emerald-500/50 inline-flex items-center space-x-1">
                <i data-lucide="badge-check" class="w-3 h-3 text-emerald-400"></i>
                <span>Official Verified Seller</span>
              </span>
            ` : ''}
          </div>

          <div class="p-4">
            <div class="flex items-center justify-between gap-2 text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              <span class="truncate">${partsEsc(part.category)}</span>
              ${displayCity ? `<span class="text-slate-500 shrink-0">${partsEsc(displayCity)}</span>` : ''}
            </div>
            <h3 onclick="openPartDetailModal('${partsEsc(part.id)}')" class="text-sm font-bold text-white group-hover:text-amber-400 transition-colors leading-snug line-clamp-2 mt-1 cursor-pointer">
              ${partsEsc(part.name)}
            </h3>

            <p class="text-[11px] text-slate-400 mt-1.5 flex items-center">
              <i data-lucide="car" class="w-3 h-3 text-amber-400 mr-1 flex-shrink-0"></i>
              <span class="truncate">${partsEsc(part.compatibility)}</span>
            </p>

            <div class="mt-2 flex items-center justify-between gap-2 text-[11px]">
              <button type="button" onclick="openSellerShopModal('${partsEsc(part.sellerId)}')" class="text-sky-400 hover:underline font-semibold truncate text-left">
                ${partsEsc(part.sellerName || 'Official Parts Shop')}
              </button>
              <span class="text-amber-300 font-bold shrink-0">★ ${Number(part.rating || 5).toFixed(1)}</span>
            </div>

            <div class="flex items-center justify-between mt-3 pt-3 border-t border-slate-800/80">
              <div>
                <span class="text-[10px] ${getPartProtectionSummary(part).badgeClass} block uppercase font-bold">${partsEsc(getPartProtectionSummary(part).label)}</span>
                <span class="text-base font-black text-amber-400 font-mono">${formatCurrency(part.price)}</span>
              </div>
              <span class="text-[10px] text-slate-400 font-mono bg-slate-900 px-2 py-1 rounded border border-slate-800">
                #${partsEsc(part.partNumber || 'OEM')}
              </span>
            </div>
          </div>
        </div>

        <div class="p-4 pt-0 space-y-2">
          <div class="grid grid-cols-2 gap-2">
            <button type="button" onclick="addToPartCart('${partsEsc(part.id)}')" ${stock <= 0 ? 'disabled' : ''} class="py-2 px-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/35 text-xs font-extrabold flex items-center justify-center space-x-1 transition-colors disabled:opacity-40">
              <i data-lucide="shopping-cart" class="w-3.5 h-3.5"></i>
              <span>Add to Cart</span>
            </button>
            <button type="button" onclick="openPartCheckoutModal('${partsEsc(part.id)}')" ${stock <= 0 ? 'disabled' : ''} class="py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center space-x-1 transition-all shadow-md shadow-emerald-600/25 disabled:opacity-40">
              <i data-lucide="zap" class="w-3.5 h-3.5"></i>
              <span>Buy Now</span>
            </button>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" onclick="openPartDetailModal('${partsEsc(part.id)}')" class="py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] font-semibold border border-slate-800 transition-colors">
              Specs &amp; Proof
            </button>
            <button type="button" onclick="toggleComparePart('${partsEsc(part.id)}')" class="py-1.5 rounded-lg ${(typeof digitalAppsState !== 'undefined' && digitalAppsState.comparePartIds.includes(part.id)) ? 'bg-cyan-500 text-slate-950 font-extrabold' : 'bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-500/30 font-semibold'} text-[11px] transition-colors">
              ${(typeof digitalAppsState !== 'undefined' && digitalAppsState.comparePartIds.includes(part.id)) ? 'Comparing ✓' : '+ Compare'}
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function renderVerifiedPartSellersDirectory() {
  const grid = document.getElementById('spare-parts-sellers-grid');
  if (!grid) return;
  const approvedSellers = getPartSellersPool().filter(s => s.status === 'approved' && s.officialBadge);
  if (!approvedSellers.length) {
    grid.innerHTML = `<div class="col-span-full p-10 rounded-2xl glass-panel border border-slate-800 text-center text-xs text-slate-400">No verified official sellers approved yet.</div>`;
    return;
  }
  grid.innerHTML = approvedSellers.map(s => {
    const productCount = (appState.parts || []).filter(p => p.sellerId === s.id && p.moderationStatus !== 'flagged' && p.moderationStatus !== 'rejected').length;
    return `
      <div class="glass-panel p-6 rounded-3xl border border-emerald-500/30 space-y-4">
        <div class="flex items-center space-x-4">
          <img src="${partsEsc(s.shopPhoto || SAMPLE_PART_IMAGES[0])}" alt="${partsEsc(s.businessName)}" class="w-16 h-16 rounded-2xl object-cover border border-emerald-500/40 shrink-0">
          <div class="min-w-0">
            <span class="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-black uppercase">
              <i data-lucide="badge-check" class="w-3 h-3"></i>
              <span>Official Verified Seller</span>
            </span>
            <h4 class="text-base font-extrabold text-white mt-1 truncate">${partsEsc(s.businessName)}</h4>
            <p class="text-[11px] text-amber-300 font-semibold">${partsEsc(s.businessType)} &bull; ${partsEsc(s.city)}</p>
          </div>
        </div>
        <div class="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300 space-y-1">
          <div><strong class="text-slate-400">Physical Address:</strong> ${partsEsc(s.shopAddress)}</div>
          <div><strong class="text-slate-400">Verified ID:</strong> <span class="font-mono text-emerald-300">${partsEsc(maskCnic(s.cnicOrRegNumber))}</span> &bull; OTP Verified</div>
          <div><strong class="text-slate-400">Track Record:</strong> ★ ${Number(s.rating || 5).toFixed(1)} (${s.reviewsCount || 0} reviews) &bull; ${s.completedOrders || 0} orders &bull; ${productCount} listings</div>
        </div>
        <div class="flex gap-2">
          <button type="button" onclick="openSellerShopModal('${partsEsc(s.id)}')" class="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs transition-colors">
            Visit Official Online Shop
          </button>
          <button type="button" onclick="openReportModal('seller', '${partsEsc(s.id)}', '${partsEsc(s.businessName)}', '${partsEsc(s.id)}')" class="px-3 py-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/40 text-xs font-bold">
            Report
          </button>
        </div>
      </div>
    `;
  }).join('');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ==========================================
// PRODUCT DETAIL MODAL & ONLINE SHOP PAGE
// ==========================================
function openPartDetailModal(partId) {
  initSparePartsMarketplaceState();
  const part = (appState.parts || []).find(p => p.id === partId);
  if (!part) return;
  const container = document.getElementById('part-detail-modal-content');
  if (!container) return;

  const stock = getPartStock(part);
  const seller = getPartSellerById(part.sellerId);
  const verified = isSellerOfficiallyVerified(part);
  const reviews = (appState.partReviews || []).filter(r => r.partId === part.id);
  const waNum = String(part.sellerWhatsapp || seller?.whatsapp || part.sellerPhone || '').replace(/[^\d]/g, '');

  container.innerHTML = `
    <div class="relative h-64 sm:h-72 w-full bg-slate-950 rounded-2xl overflow-hidden mb-5">
      <img id="part-detail-main-img" src="${partsEsc(part.image)}" alt="${partsEsc(part.name)}" class="w-full h-full object-cover">
      <div class="absolute top-3 left-3 flex flex-wrap gap-1.5">
        <span class="px-2.5 py-1 rounded-xl bg-slate-950/90 border border-slate-700 text-amber-400 text-xs font-bold">
          ${partsEsc(part.category)} &bull; ${partsEsc(part.condition)}
        </span>
        ${part.vehicleType ? `<span class="px-2.5 py-1 rounded-xl bg-sky-950/90 border border-sky-500/40 text-sky-300 text-xs font-bold">${partsEsc(part.vehicleType)}</span>` : ''}
      </div>
      ${verified ? `
        <span class="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-emerald-950/95 border border-emerald-500/60 text-emerald-300 text-xs font-black inline-flex items-center space-x-1.5">
          <i data-lucide="badge-check" class="w-4 h-4 text-emerald-400"></i>
          <span>Official Verified Seller</span>
        </span>
      ` : ''}
    </div>

    ${Array.isArray(part.images) && part.images.length > 1 ? `
      <div class="flex gap-2 mb-5 overflow-x-auto pb-1">
        ${part.images.map(img => `
          <img src="${partsEsc(img)}" onclick="document.getElementById('part-detail-main-img').src=this.src" class="w-16 h-12 rounded-xl object-cover border border-slate-700 hover:border-amber-400 cursor-pointer shrink-0">
        `).join('')}
      </div>
    ` : ''}

    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-xs text-slate-400 font-mono">Part #: ${partsEsc(part.partNumber || 'OEM-GENUINE')}</span>
      <button type="button" onclick="openReportModal('part', '${partsEsc(part.id)}', '${partsEsc(part.name)}', '${partsEsc(part.sellerId)}')" class="text-[11px] font-bold text-rose-400 hover:underline flex items-center space-x-1">
        <i data-lucide="flag" class="w-3.5 h-3.5"></i>
        <span>Report Suspicious Listing</span>
      </button>
    </div>

    <h2 class="text-xl sm:text-2xl font-black text-white heading-font mt-1">${partsEsc(part.name)}</h2>

    <div class="flex flex-wrap items-center gap-3 my-4">
      <span class="text-3xl font-black text-amber-400 font-mono">${formatCurrency(part.price)}</span>
      <span class="px-2.5 py-1 rounded-full text-xs font-bold ${stock > 0 ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'}">
        ${stock > 0 ? `In Stock (${stock} units)` : 'Out of Stock'}
      </span>
      <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
        ★ ${Number(part.rating || 5).toFixed(1)} (${reviews.length || part.reviewsCount || 0} Reviews)
      </span>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 my-4 p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs">
      <div>
        <span class="text-slate-500 block text-[10px] uppercase font-bold">Make / Model / Year Fitment</span>
        <span class="text-slate-200 font-semibold">${partsEsc(part.make || 'Multi-Brand')} ${partsEsc(part.model || '')} (${part.yearFrom || 2005}–${part.yearTo || 2026})</span>
        <p class="text-[11px] text-slate-400 mt-0.5">${partsEsc(part.compatibility)}</p>
      </div>
      <div>
        <span class="text-slate-500 block text-[10px] uppercase font-bold">Seller &amp; Shop Verification</span>
        <button type="button" onclick="closeModal('modal-part-detail'); openSellerShopModal('${partsEsc(part.sellerId)}')" class="text-amber-400 hover:underline font-bold text-left">
          ${partsEsc(part.sellerName || seller?.businessName || 'Official Parts Shop')} &rarr;
        </button>
        <p class="text-[11px] text-emerald-300 mt-0.5">${verified ? 'CNIC &amp; Business Docs Verified by Admin' : 'Seller Verification Checked'}</p>
      </div>
      <div>
        <span class="text-slate-500 block text-[10px] uppercase font-bold">Warranty &amp; Protection</span>
        <span class="text-slate-200 font-medium">${partsEsc(part.warranty || '1 Year Genuine Warranty')}</span>
      </div>
      <div>
        <span class="text-slate-500 block text-[10px] uppercase font-bold">Escrow &amp; Returns</span>
        <span class="text-emerald-400 font-medium">${partsEsc(part.returnPolicy || '7-Day Escrow Protected Return')}</span>
      </div>
    </div>

    <div class="mb-5">
      <h4 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Technical Description</h4>
      <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">${partsEsc(part.description)}</p>
    </div>

    <div class="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-200 mb-5 flex items-start space-x-2.5">
      <i data-lucide="shield-check" class="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"></i>
      <span><strong>Escrow Buyer Protection:</strong> Online payments are held safely in Escrow and released to the verified seller ONLY after you confirm delivery &amp; part inspection.</span>
    </div>

    <div class="flex flex-wrap items-center gap-2.5 pt-4 border-t border-slate-800">
      ${waNum ? `
        <a href="https://wa.me/${waNum}?text=${encodeURIComponent(`Assalam-o-Alaikum, inquiring about Spare Part: ${part.name} (#${part.partNumber || ''}) on Desi Hood Cars.`)}" target="_blank" rel="noopener noreferrer" class="px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/35 text-xs font-bold inline-flex items-center space-x-1.5 transition-colors">
          <i data-lucide="message-circle" class="w-4 h-4"></i>
          <span>Contact Seller</span>
        </a>
      ` : ''}
      <button type="button" onclick="addToPartCart('${partsEsc(part.id)}')" ${stock <= 0 ? 'disabled' : ''} class="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center space-x-1.5 transition-colors disabled:opacity-40">
        <i data-lucide="shopping-cart" class="w-4 h-4"></i>
        <span>Add to Cart</span>
      </button>
      <button type="button" onclick="closeModal('modal-part-detail'); openPartCheckoutModal('${partsEsc(part.id)}')" ${stock <= 0 ? 'disabled' : ''} class="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs uppercase tracking-wider flex items-center justify-center space-x-2 shadow-lg shadow-emerald-600/30 disabled:opacity-40">
        <i data-lucide="zap" class="w-4 h-4"></i>
        <span>Buy Now (${formatCurrency(part.price)})</span>
      </button>
    </div>

    ${reviews.length ? `
      <div class="mt-6 pt-5 border-t border-slate-800 space-y-2.5">
        <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-300">Verified Customer Reviews (${reviews.length})</h4>
        ${reviews.map(rv => `
          <div class="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
            <div class="flex items-center justify-between">
              <strong class="text-white">${partsEsc(rv.buyerName)}</strong>
              <span class="text-amber-400 font-bold">${'★'.repeat(Math.min(5, Math.max(1, Number(rv.rating || 5))))}</span>
            </div>
            <p class="text-slate-300 mt-1">${partsEsc(rv.comment)}</p>
          </div>
        `).join('')}
      </div>
    ` : ''}
  `;

  openModal('modal-part-detail');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function openSellerShopModal(sellerId) {
  initSparePartsMarketplaceState();
  const seller = getPartSellerById(sellerId);
  const content = document.getElementById('seller-shop-modal-content');
  if (!content) return;

  if (!seller) {
    showToast('Shop Not Found', 'This shop profile is unavailable.', 'info');
    return;
  }

  const sellerParts = (appState.parts || []).filter(p => p.sellerId === seller.id && p.moderationStatus !== 'flagged' && p.moderationStatus !== 'rejected');
  const verified = seller.status === 'approved' && seller.officialBadge;

  content.innerHTML = `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
      <div class="flex items-center space-x-4">
        <img src="${partsEsc(seller.shopPhoto || SAMPLE_PART_IMAGES[0])}" alt="${partsEsc(seller.businessName)}" class="w-20 h-20 rounded-2xl object-cover border-2 ${verified ? 'border-emerald-500/60' : 'border-slate-700'}">
        <div>
          ${verified ? `
            <span class="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-black uppercase">
              <i data-lucide="badge-check" class="w-3.5 h-3.5"></i>
              <span>Official Verified Seller</span>
            </span>
          ` : `<span class="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold uppercase">${partsEsc(seller.status)}</span>`}
          <h3 class="text-xl sm:text-2xl font-extrabold text-white heading-font mt-1">${partsEsc(seller.businessName)}</h3>
          <p class="text-xs text-amber-300 font-semibold">${partsEsc(seller.businessType)} &bull; ${partsEsc(seller.city)}, ${partsEsc(seller.country)}</p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <a href="https://wa.me/${String(seller.whatsapp || seller.phone || '').replace(/[^\d]/g, '')}" target="_blank" rel="noopener noreferrer" class="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs">
          WhatsApp Shop
        </a>
        <button type="button" onclick="closeModal('modal-seller-shop'); openReportModal('seller', '${partsEsc(seller.id)}', '${partsEsc(seller.businessName)}', '${partsEsc(seller.id)}')" class="px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/40 text-xs font-bold">
          Report Seller
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 my-5 text-xs">
      <div class="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
        <span class="text-[10px] text-slate-500 uppercase font-bold block">Verified Business Details</span>
        <p class="text-slate-200 mt-1">Owner: <strong>${partsEsc(seller.ownerName)}</strong></p>
        <p class="text-slate-400">Reg/CNIC: <span class="font-mono text-emerald-300">${partsEsc(maskCnic(seller.cnicOrRegNumber))}</span></p>
        <p class="text-slate-400">Mobile OTP: <span class="text-emerald-400 font-bold">${seller.otpVerified ? 'Verified' : 'Checked'}</span></p>
      </div>
      <div class="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
        <span class="text-[10px] text-slate-500 uppercase font-bold block">Physical Shop Location</span>
        <p class="text-slate-200 mt-1">${partsEsc(seller.shopAddress)}</p>
        <p class="text-slate-400 mt-0.5">Tel: ${partsEsc(seller.phone)}</p>
      </div>
      <div class="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
        <span class="text-[10px] text-slate-500 uppercase font-bold block">Customer Trust Metrics</span>
        <p class="text-amber-400 font-extrabold text-base mt-1">★ ${Number(seller.rating || 5).toFixed(1)} / 5.0</p>
        <p class="text-slate-400">${seller.reviewsCount || 0} Reviews &bull; ${seller.completedOrders || 0} Completed Orders</p>
      </div>
    </div>

    <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-3">Available Parts from this Shop (${sellerParts.length})</h4>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
      ${sellerParts.length ? sellerParts.map(p => `
        <div onclick="closeModal('modal-seller-shop'); openPartDetailModal('${partsEsc(p.id)}')" class="p-3 rounded-2xl bg-slate-950 border border-slate-800 hover:border-amber-500/50 cursor-pointer flex items-center space-x-3 transition-colors">
          <img src="${partsEsc(p.image)}" alt="${partsEsc(p.name)}" class="w-16 h-12 rounded-xl object-cover border border-slate-700 shrink-0">
          <div class="min-w-0 flex-1">
            <h5 class="text-xs font-bold text-white truncate">${partsEsc(p.name)}</h5>
            <p class="text-[10px] text-slate-400 truncate">${partsEsc(p.condition)} &bull; ${getPartStock(p)} in stock</p>
            <p class="text-xs font-black text-amber-400 font-mono mt-0.5">${formatCurrency(p.price)}</p>
          </div>
        </div>
      `).join('') : '<p class="text-xs text-slate-500 col-span-full">No active parts listed right now.</p>'}
    </div>
  `;

  openModal('modal-seller-shop');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ==========================================
// SHOPPING CART, BUY NOW & ESCROW CHECKOUT
// ==========================================
function updateCartBadgeCount() {
  const totalQty = (partsMarketState.cart || []).reduce((acc, item) => acc + Number(item.qty || 1), 0);
  const badge = document.getElementById('parts-cart-count');
  if (badge) badge.textContent = totalQty;
}

function addToPartCart(partId) {
  initSparePartsMarketplaceState();
  const part = (appState.parts || []).find(p => p.id === partId);
  if (!part) return;
  const stock = getPartStock(part);
  if (stock <= 0) {
    showToast('Out of Stock', `"${part.name}" is currently out of stock.`, 'error');
    return;
  }

  const existing = partsMarketState.cart.find(c => c.partId === partId);
  if (existing) {
    if (existing.qty >= stock) {
      showToast('Max Stock Reached', `Only ${stock} unit(s) available from ${part.sellerName}.`, 'info');
      return;
    }
    existing.qty += 1;
  } else {
    partsMarketState.cart.push({ partId: part.id, qty: 1 });
  }

  persistPartsMarketplaceLocalState();
  updateCartBadgeCount();
  showToast('Added to Cart', `"${part.name}" added to your Spare Parts Cart.`, 'success');
}

function updateCartItemQty(partId, delta) {
  const item = partsMarketState.cart.find(c => c.partId === partId);
  if (!item) return;
  const part = (appState.parts || []).find(p => p.id === partId);
  const maxStock = part ? getPartStock(part) : 99;
  const nextQty = Number(item.qty || 1) + delta;
  if (nextQty <= 0) {
    partsMarketState.cart = partsMarketState.cart.filter(c => c.partId !== partId);
  } else {
    item.qty = Math.min(maxStock, nextQty);
  }
  persistPartsMarketplaceLocalState();
  updateCartBadgeCount();
  renderPartsCartModal();
}

function openPartsCartModal() {
  initSparePartsMarketplaceState();
  renderPartsCartModal();
  openModal('modal-parts-cart');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function renderPartsCartModal() {
  const listEl = document.getElementById('parts-cart-items-list');
  const subtotalEl = document.getElementById('parts-cart-subtotal');
  const checkoutBtn = document.getElementById('parts-cart-checkout-btn');
  if (!listEl) return;

  const validItems = [];
  let subtotal = 0;

  (partsMarketState.cart || []).forEach(entry => {
    const part = (appState.parts || []).find(p => p.id === entry.partId);
    if (part) {
      const qty = Math.max(1, Number(entry.qty || 1));
      subtotal += Number(part.price || 0) * qty;
      validItems.push({ part, qty });
    }
  });

  if (subtotalEl) subtotalEl.textContent = formatCurrency(subtotal);
  if (checkoutBtn) checkoutBtn.disabled = validItems.length === 0;

  if (!validItems.length) {
    listEl.innerHTML = `<div class="p-8 text-center text-xs text-slate-400">Your spare parts cart is empty. Browse genuine Car &amp; SUV parts and click Add to Cart.</div>`;
    return;
  }

  listEl.innerHTML = validItems.map(({ part, qty }) => `
    <div class="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
      <div class="flex items-center space-x-3 min-w-0">
        <img src="${partsEsc(part.image)}" alt="" class="w-14 h-11 rounded-xl object-cover border border-slate-700 shrink-0">
        <div class="min-w-0">
          <h5 class="text-xs font-bold text-white truncate">${partsEsc(part.name)}</h5>
          <p class="text-[10px] text-slate-400 truncate">${partsEsc(part.sellerName)} &bull; ${formatCurrency(part.price)} each</p>
        </div>
      </div>
      <div class="flex items-center space-x-2 shrink-0">
        <button type="button" onclick="updateCartItemQty('${partsEsc(part.id)}', -1)" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs">-</button>
        <span class="text-xs font-bold text-white w-5 text-center">${qty}</span>
        <button type="button" onclick="updateCartItemQty('${partsEsc(part.id)}', 1)" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs">+</button>
      </div>
    </div>
  `).join('');
}

function proceedFromCartToCheckout() {
  closeModal('modal-parts-cart');
  openPartCheckoutModal(null, 'cart');
}

function getCheckoutItemsAndSeller() {
  const itemsToOrder = [];
  if (partsMarketState.activeCheckoutMode === 'buy-now' && partsMarketState.buyNowPartId) {
    const part = (appState.parts || []).find(p => p.id === partsMarketState.buyNowPartId);
    if (part) itemsToOrder.push({ part, qty: 1 });
  } else {
    (partsMarketState.cart || []).forEach(c => {
      const part = (appState.parts || []).find(p => p.id === c.partId);
      if (part) itemsToOrder.push({ part, qty: Math.max(1, Number(c.qty || 1)) });
    });
  }
  const subtotalUsd = itemsToOrder.reduce((sum, x) => sum + Number(x.part.price || 0) * x.qty, 0);
  const sellerIso = (itemsToOrder[0]?.part?.country || 'PK').toUpperCase();
  return { itemsToOrder, subtotalUsd, sellerIso };
}

function buildLocalCheckoutQuote(buyerIso, sellerIso, subtotalUsd, shippingCarrier, paymentMode) {
  const bProfile = (typeof findGlobalCountry === 'function' && findGlobalCountry(buyerIso)) || getSelectedGlobalCountryProfile();
  const sProfile = (typeof findGlobalCountry === 'function' && findGlobalCountry(sellerIso)) || bProfile;
  const overrides = (typeof appState !== 'undefined' && appState.globalCountryOverrides) || {};
  const bOv = overrides[bProfile.iso2] || {};
  const vatPct = bOv.vatPct !== undefined ? Number(bOv.vatPct) : Number(bProfile.vatPct || 0);
  const fxRateUsd = bOv.fxRateUsd !== undefined ? Number(bOv.fxRateUsd) : Number(bProfile.fxRateUsd || 1);
  const isCross = bProfile.iso2 !== sProfile.iso2;
  const shippingFeeUsd = subtotalUsd <= 0 ? 0 : (isCross ? (String(shippingCarrier).toLowerCase().includes('dhl') ? 48 : 39) : 8.5);
  const isOnline = paymentMode === 'stripe' || paymentMode === 'escrow_com' || paymentMode === 'paypal';
  const gatewayFeeUsd = isOnline ? Number(((subtotalUsd + shippingFeeUsd) * (isCross ? 0.039 : 0.029) + 0.3).toFixed(2)) : 0;
  const fxConversionFeeUsd = (isOnline && bProfile.currency !== 'USD') ? Number(((subtotalUsd + shippingFeeUsd) * 0.01).toFixed(2)) : 0;
  const estimatedTaxVatUsd = Number(((subtotalUsd * vatPct) / 100).toFixed(2));
  const totalUsd = Number((subtotalUsd + shippingFeeUsd + gatewayFeeUsd + fxConversionFeeUsd + estimatedTaxVatUsd).toFixed(2));
  const totalLocal = Number((totalUsd * fxRateUsd).toFixed(2));
  const kycAmlRequired = totalUsd >= 1500 || Boolean(bProfile.highRiskKycMandatory || sProfile.highRiskKycMandatory);
  const sanctionedBlocked = Boolean(bProfile.sanctionedBlocked || bOv.forceSanctionedBlocked || sProfile.sanctionedBlocked);
  return {
    buyerCountry: bProfile,
    sellerCountry: sProfile,
    isCrossBorder: isCross,
    currency: bProfile.currency,
    fxRateUsd,
    itemsSubtotalUsd: Number(subtotalUsd.toFixed(2)),
    shippingFeeUsd,
    gatewayFeeUsd,
    fxConversionFeeUsd,
    vatPct,
    estimatedTaxVatUsd,
    totalUsd,
    totalLocal,
    kycAmlRequired,
    kycThresholdUsd: 1500,
    sanctionedBlocked
  };
}

function updateCheckoutPaymentAndShippingOptions(countryIso, preservePayment = false) {
  const effective = getEffectiveClientCountryProfile(countryIso);
  const shipSel = document.getElementById('checkout-shipping-carrier');
  if (shipSel) {
    const prev = shipSel.value;
    const opts = effective.shippingOptions || ['DHL Express Worldwide'];
    shipSel.innerHTML = opts.map(o => `<option value="${partsEsc(o)}" ${o === prev ? 'selected' : ''}>${partsEsc(o)}</option>`).join('');
  }

  const paySel = document.getElementById('checkout-payment-method');
  const statusBanner = document.getElementById('checkout-provider-compliance-banner');
  const submitBtn = document.getElementById('checkout-submit-btn');

  if (paySel) {
    const prevPay = preservePayment ? paySel.value : '';
    const options = [];
    if (effective.sanctionedBlocked) {
      options.push(`<option value="blocked">Transactions Blocked — Sanctions / Legal Compliance Restriction</option>`);
    } else {
      if (effective.activeProviders.includes('stripe')) {
        options.push(`<option value="stripe">Licensed Escrow Hold via Stripe Connect (Cards / Apple Pay)</option>`);
      }
      if (effective.activeProviders.includes('escrow_com')) {
        options.push(`<option value="escrow_com">Licensed Multi-Party Escrow via Escrow.com</option>`);
      }
      if (effective.activeProviders.includes('paypal')) {
        options.push(`<option value="paypal">Licensed Authorization Hold via PayPal Commerce</option>`);
      }
      if (effective.codSupported) {
        options.push(`<option value="cod">Cash on Delivery — Verified Courier Handover (No Online Escrow Claimed)</option>`);
      }
      options.push(`<option value="direct_request">Direct Verified Seller Order Request / Proforma Invoice (No Online Escrow)</option>`);
    }
    paySel.innerHTML = options.join('');
    if (prevPay && Array.from(paySel.options).some(o => o.value === prevPay)) {
      paySel.value = prevPay;
    }
  }

  if (statusBanner) {
    if (effective.sanctionedBlocked) {
      statusBanner.className = 'p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-[11px] text-rose-200';
      statusBanner.innerHTML = `<strong>Compliance Block (${partsEsc(effective.name)}):</strong> ${partsEsc(effective.complianceNote)}`;
    } else if (effective.onlineEscrowActive) {
      statusBanner.className = 'p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-[11px] text-emerald-200';
      statusBanner.innerHTML = `<strong>Verified Licensed Escrow (${partsEsc(effective.activeProviders.join(', '))}):</strong> Payments are processed &amp; held only via verified gateway webhook confirmation until delivery completion.`;
    } else {
      statusBanner.className = 'p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-200';
      statusBanner.innerHTML = `<strong>Payment Gateway Pending Activation for ${partsEsc(effective.name)}:</strong> Live licensed escrow credentials are not yet activated for this jurisdiction. Desi Hood Cars does <u>not</u> simulate escrow — only Cash on Delivery (where supported) or Direct Verified Seller Order Request is available.`;
    }
  }
  if (submitBtn) {
    submitBtn.disabled = Boolean(effective.sanctionedBlocked || !effective.adminEnabled);
  }
}

function getEffectiveClientCountryProfile(isoOrName) {
  const prev = partsMarketState.selectedGlobalCountryIso;
  partsMarketState.selectedGlobalCountryIso = isoOrName || prev;
  const prof = getSelectedGlobalCountryProfile();
  partsMarketState.selectedGlobalCountryIso = prev;
  return prof;
}

async function recalculateCheckoutQuote() {
  const { subtotalUsd, sellerIso } = getCheckoutItemsAndSeller();
  const buyerIso = document.getElementById('checkout-country')?.value || partsMarketState.selectedGlobalCountryIso || 'PK';
  const shippingCarrier = document.getElementById('checkout-shipping-carrier')?.value || '';
  const paymentMode = document.getElementById('checkout-payment-method')?.value || 'cod';

  updateCheckoutPaymentAndShippingOptions(buyerIso, true);
  const actualPaymentMode = document.getElementById('checkout-payment-method')?.value || paymentMode;

  let quote = buildLocalCheckoutQuote(buyerIso, sellerIso, subtotalUsd, shippingCarrier, actualPaymentMode);
  try {
    const qRes = await fetch('/api/global-escrow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        action: 'calculate-quote',
        itemsSubtotalUsd: subtotalUsd,
        buyerCountry: buyerIso,
        sellerCountry: sellerIso,
        currency: quote.currency,
        shippingCarrier,
        paymentMode: actualPaymentMode
      })
    });
    const qData = await qRes.json().catch(() => null);
    if (qRes.ok && qData?.ok && qData.quote) quote = qData.quote;
  } catch {}

  partsMarketState.lastQuote = quote;

  const setHtml = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };
  setHtml('checkout-quote-breakdown', `
    <div class="flex justify-between"><span>Items Subtotal (USD Base):</span><span class="font-mono">$${quote.itemsSubtotalUsd.toFixed(2)}</span></div>
    <div class="flex justify-between"><span>Shipping (${partsEsc(shippingCarrier || 'Standard')}, ${quote.isCrossBorder ? 'International' : 'Domestic'}):</span><span class="font-mono">$${quote.shippingFeeUsd.toFixed(2)}</span></div>
    <div class="flex justify-between"><span>Gateway / Processing Fee:</span><span class="font-mono">$${quote.gatewayFeeUsd.toFixed(2)}</span></div>
    <div class="flex justify-between"><span>FX Conversion Charge (${partsEsc(quote.currency)}):</span><span class="font-mono">$${quote.fxConversionFeeUsd.toFixed(2)}</span></div>
    <div class="flex justify-between"><span>Est. VAT / Import Duty (${quote.vatPct}%):</span><span class="font-mono">$${quote.estimatedTaxVatUsd.toFixed(2)}</span></div>
  `);
  setHtml('checkout-total-price', `$${quote.totalUsd.toFixed(2)} <span class="text-xs text-slate-400 font-normal">(&approx; ${partsEsc(quote.currency)} ${formatNumber(Math.round(quote.totalLocal))})</span>`);

  const kycWrap = document.getElementById('checkout-kyc-wrapper');
  const kycInput = document.getElementById('checkout-kyc-id');
  if (kycWrap) kycWrap.classList.toggle('hidden', !quote.kycAmlRequired);
  if (kycInput) kycInput.required = Boolean(quote.kycAmlRequired);
}

function openPartCheckoutModal(partId = null, mode = 'buy-now') {
  initSparePartsMarketplaceState();
  partsMarketState.activeCheckoutMode = partId ? 'buy-now' : mode;
  partsMarketState.buyNowPartId = partId || null;

  let total = 0;
  let summaryText = '';

  if (partsMarketState.activeCheckoutMode === 'buy-now' && partId) {
    const part = (appState.parts || []).find(p => p.id === partId);
    if (!part) return;
    if (getPartStock(part) <= 0) {
      showToast('Out of Stock', 'This spare part is out of stock.', 'error');
      return;
    }
    total = Number(part.price || 0);
    summaryText = `Direct Buy Now: ${part.name} (#${part.partNumber || 'OEM'})`;
  } else {
    const items = (partsMarketState.cart || []).map(c => ({
      part: (appState.parts || []).find(p => p.id === c.partId),
      qty: Number(c.qty || 1)
    })).filter(x => x.part);
    if (!items.length) {
      showToast('Empty Cart', 'Add at least one spare part to checkout.', 'info');
      return;
    }
    total = items.reduce((sum, x) => sum + Number(x.part.price || 0) * x.qty, 0);
    const totalCount = items.reduce((sum, x) => sum + x.qty, 0);
    summaryText = `Cart Checkout: ${totalCount} item(s) — ${items.map(x => `${x.part.name} (x${x.qty})`).join(', ')}`;
  }

  const buyerProfile = getSelectedGlobalCountryProfile();
  populateGlobalCountrySelects('checkout-country', buyerProfile.iso2);

  const hiddenId = document.getElementById('checkout-part-id');
  const summaryEl = document.getElementById('checkout-part-summary');
  const totalEl = document.getElementById('checkout-total-price');
  if (hiddenId) hiddenId.value = partId || 'CART';
  if (summaryEl) summaryEl.textContent = summaryText;
  if (totalEl) totalEl.textContent = formatCurrency(total);

  updateCheckoutPaymentAndShippingOptions(buyerProfile.iso2, false);
  openModal('modal-part-checkout');
  recalculateCheckoutQuote();
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function handlePartCheckoutSubmit(e) {
  e.preventDefault();
  initSparePartsMarketplaceState();

  const { itemsToOrder, subtotalUsd, sellerIso } = getCheckoutItemsAndSeller();
  if (!itemsToOrder.length) {
    showToast('Checkout Error', 'No valid parts selected for purchase.', 'error');
    return;
  }

  const customerName = document.getElementById('checkout-name').value.trim();
  const phone = document.getElementById('checkout-phone').value.trim();
  const email = document.getElementById('checkout-email').value.trim().toLowerCase();
  const countryIso = document.getElementById('checkout-country').value.trim();
  const countryObj = (typeof findGlobalCountry === 'function' && findGlobalCountry(countryIso)) || getSelectedGlobalCountryProfile();
  const city = document.getElementById('checkout-city').value.trim();
  const address = document.getElementById('checkout-address').value.trim();
  const shippingCarrier = document.getElementById('checkout-shipping-carrier')?.value || 'DHL Express Worldwide';
  const paymentMode = document.getElementById('checkout-payment-method').value;
  const kycDocumentId = (document.getElementById('checkout-kyc-id')?.value || '').trim();

  if (paymentMode === 'blocked' || countryObj.sanctionedBlocked) {
    showToast('Compliance Block', 'Transactions are prohibited in sanctioned or disabled jurisdictions.', 'error');
    return;
  }

  const quote = partsMarketState.lastQuote || buildLocalCheckoutQuote(countryObj.iso2, sellerIso, subtotalUsd, shippingCarrier, paymentMode);
  if (quote.kycAmlRequired && kycDocumentId.length < 6) {
    showToast('KYC / AML Required', `Orders of $${quote.kycThresholdUsd}+ USD require a valid Passport / National ID number.`, 'error');
    return;
  }

  const primarySellerId = itemsToOrder[0].part.sellerId || 'psel-pk-lahore';
  const sellerObj = getPartSellerById(primarySellerId);
  const primarySellerName = itemsToOrder[0].part.sellerName || sellerObj?.businessName || 'Official Verified Seller';
  const trackingCode = 'DHC-TRK-' + Math.floor(100000 + Math.random() * 900000);
  const orderId = 'pord-' + Date.now();

  const isOnlineEscrowGateway = paymentMode === 'stripe' || paymentMode === 'escrow_com' || paymentMode === 'paypal';
  let providerSessionId = '';
  let providerTransactionId = '';
  let escrowState = '';
  let orderStatus = '';
  let paymentStatus = '';
  let checkoutRedirectUrl = '';

  if (isOnlineEscrowGateway) {
    const res = await fetch('/api/global-escrow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        action: 'create-escrow-session',
        provider: paymentMode,
        orderId,
        trackingCode,
        itemsSubtotalUsd: subtotalUsd,
        buyerCountry: countryObj.iso2,
        sellerCountry: sellerIso,
        currency: quote.currency,
        shippingCarrier,
        customerEmail: email,
        sellerEmail: sellerObj?.email || '',
        kycDocumentId,
        itemSummary: itemsToOrder.map(x => `${x.part.name} x${x.qty}`).join(', '),
        returnOrigin: window.location.origin
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok || !data?.checkoutUrl) {
      showToast('Licensed Gateway Required', data?.message || 'Online escrow requires live provider credentials & webhook verification. Select Cash on Delivery or Direct Verified Order Request instead.', 'error');
      return;
    }
    providerSessionId = data.providerSessionId || '';
    providerTransactionId = data.providerTransactionId || data.providerOrderId || '';
    checkoutRedirectUrl = data.checkoutUrl;
    paymentStatus = 'PENDING_GATEWAY_CHECKOUT';
    escrowState = `Awaiting ${paymentMode.toUpperCase()} Webhook Verification`;
    orderStatus = 'Pending Gateway Authorization';
  } else if (paymentMode === 'cod') {
    paymentStatus = 'COD_UNPAID_ON_DELIVERY';
    escrowState = 'COD Protection (Pay Courier Upon Inspection — No Online Escrow)';
    orderStatus = 'Confirmed COD Dispatch Request';
  } else {
    paymentStatus = 'DIRECT_SELLER_REQUEST_UNPAID';
    escrowState = 'Direct Verified Seller Request (No Online Escrow)';
    orderStatus = 'Awaiting Seller Proforma & Payment Confirmation';
  }

  const order = {
    id: orderId,
    trackingCode,
    sellerId: primarySellerId,
    sellerName: primarySellerName,
    sellerCountry: sellerIso,
    partId: itemsToOrder[0].part.id,
    partName: itemsToOrder.length === 1 ? itemsToOrder[0].part.name : `${itemsToOrder[0].part.name} + ${itemsToOrder.length - 1} more`,
    items: itemsToOrder.map(x => ({
      partId: x.part.id,
      partName: x.part.name,
      sellerId: x.part.sellerId || primarySellerId,
      sellerName: x.part.sellerName || primarySellerName,
      qty: x.qty,
      unitPrice: Number(x.part.price || 0),
      image: x.part.image
    })),
    price: subtotalUsd,
    subtotal: subtotalUsd,
    quoteBreakdown: {
      itemsSubtotalUsd: quote.itemsSubtotalUsd,
      shippingFeeUsd: quote.shippingFeeUsd,
      gatewayFeeUsd: quote.gatewayFeeUsd,
      fxConversionFeeUsd: quote.fxConversionFeeUsd,
      vatPct: quote.vatPct,
      estimatedTaxVatUsd: quote.estimatedTaxVatUsd,
      totalUsd: quote.totalUsd,
      totalLocal: quote.totalLocal,
      currency: quote.currency,
      fxRateUsd: quote.fxRateUsd
    },
    shippingCarrier,
    currency: quote.currency || 'USD',
    customerName,
    customerEmail: email,
    phone,
    customerPhone: phone,
    country: countryObj.name,
    countryIso: countryObj.iso2,
    city,
    address,
    kycAmlVerified: Boolean(quote.kycAmlRequired && kycDocumentId),
    kycRefMasked: kycDocumentId ? `${kycDocumentId.slice(0, 4)}****` : '',
    paymentProvider: paymentMode,
    paymentMethod: document.getElementById('checkout-payment-method')?.selectedOptions?.[0]?.textContent || paymentMode,
    paymentStatus,
    providerSessionId,
    providerTransactionId,
    escrowStatus: escrowState,
    orderStatus,
    status: orderStatus,
    buyerConfirmed: false,
    auditTrail: [
      {
        ts: new Date().toISOString(),
        event: isOnlineEscrowGateway ? `GATEWAY_SESSION_INITIATED (${paymentMode})` : `ORDER_REQUEST_LOGGED (${paymentMode})`,
        actor: customerName
      }
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  appState.partOrders.unshift(order);

  // Decrement stock cleanly and persist updated spare parts + order + audit log
  const ops = [];
  for (const x of itemsToOrder) {
    const nextStock = Math.max(0, getPartStock(x.part) - x.qty);
    x.part.inStock = nextStock;
    x.part.stock = nextStock;
    if (typeof sbSaveSparePart === 'function') {
      ops.push(sbSaveSparePart(x.part));
    }
  }
  if (typeof sbSavePartsMarketplaceRecord === 'function') {
    ops.push(sbSavePartsMarketplaceRecord('order', order));
  }
  ops.push(
    fetch('/api/global-escrow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'record-audit',
        eventType: isOnlineEscrowGateway ? 'ESCROW_CHECKOUT_INITIATED' : 'DIRECT_OR_COD_ORDER_CREATED',
        details: {
          orderId,
          trackingCode,
          buyerCountry: countryObj.iso2,
          sellerCountry: sellerIso,
          paymentProvider: paymentMode,
          totalUsd: quote.totalUsd,
          actor: customerName,
          email
        }
      })
    }).catch(() => null)
  );
  if (partsMarketState.activeCheckoutMode === 'cart') {
    partsMarketState.cart = [];
    updateCartBadgeCount();
  }

  persistPartsMarketplaceLocalState();
  await Promise.all(ops);

  closeModal('modal-part-checkout');
  renderSpareParts();
  if (typeof renderAdminPartsHub === 'function' && appState.isOwnerAuthenticated) renderAdminPartsHub();

  if (checkoutRedirectUrl) {
    window.location.href = checkoutRedirectUrl;
    return;
  }

  showToast('Order Logged!', `Order ${trackingCode} created (${escrowState}).`, 'success');
  openPartOrdersModal(trackingCode);
}

// ==========================================
// ORDER TRACKING, CANCELLATION, ESCROW RELEASE, REFUNDS & REVIEWS
// ==========================================
function openPartOrdersModal(prefillQuery = '') {
  initSparePartsMarketplaceState();
  const qEl = document.getElementById('orders-search-input');
  if (qEl && prefillQuery) qEl.value = prefillQuery;
  renderPartOrdersModal();
  openModal('modal-part-orders');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function renderPartOrdersModal() {
  const container = document.getElementById('part-orders-tracking-list');
  if (!container) return;
  const q = (document.getElementById('orders-search-input')?.value || '').toLowerCase().trim();

  const orders = (appState.partOrders || []).filter(o => {
    if (!q) return true;
    const hay = `${o.id} ${o.trackingCode || ''} ${o.partName || ''} ${o.customerEmail || ''} ${o.customerPhone || o.phone || ''} ${o.customerName || ''}`.toLowerCase();
    return hay.includes(q);
  });

  if (!orders.length) {
    container.innerHTML = `<div class="p-8 text-center text-xs text-slate-400">No spare part orders found matching "${partsEsc(q)}". Place an order via Cart or Buy Now to track deliveries &amp; Escrow status here.</div>`;
    return;
  }

  container.innerHTML = orders.map(o => {
    const status = o.orderStatus || o.status || 'Confirmed';
    const hasProviderTx = Boolean(o.providerTransactionId && o.paymentProvider && o.paymentProvider !== 'cod' && o.paymentProvider !== 'direct_request');
    const isCancelled = status.includes('Cancelled');
    const isRefunded = String(o.escrowStatus || '').includes('Refunded');
    const isReleased = String(o.escrowStatus || '').includes('Released') || status.includes('Delivered & Completed');
    const canCancel = !isCancelled && !isRefunded && !isReleased && !status.includes('Dispatched') && !status.includes('Delivered');
    const canConfirmDelivery = !isCancelled && !isRefunded && !isReleased;
    const canRequestRefund = !isCancelled && !isRefunded && !String(o.escrowStatus || '').includes('Dispute');

    const escrowBadgeCls = isReleased
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : isRefunded
        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
        : String(o.escrowStatus || '').includes('Dispute')
          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
          : 'bg-amber-500/20 text-amber-300 border-amber-500/40';

    const confirmBtnLabel = hasProviderTx
      ? 'Confirm Delivery &amp; Trigger Provider Release'
      : 'Confirm Parcel Received (Complete COD / Direct Order)';

    return `
      <div class="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
          <div>
            <span class="font-mono font-black text-amber-400">${partsEsc(o.trackingCode || o.id)}</span>
            <span class="text-slate-500 ml-2">&bull; ${new Date(o.createdAt).toLocaleString()}</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase ${escrowBadgeCls}">
              ${partsEsc(o.escrowStatus || 'Unpaid Direct Request')}
            </span>
            <span class="px-2.5 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-bold">
              ${partsEsc(status)}
            </span>
          </div>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h5 class="text-sm font-extrabold text-white">${partsEsc(o.partName)}</h5>
            <p class="text-slate-400">Buyer: ${partsEsc(o.customerName)} (${partsEsc(o.city)}, ${partsEsc(o.country)}) &bull; Carrier: ${partsEsc(o.shippingCarrier || 'Standard Courier')}</p>
            <p class="text-slate-400">Payment: ${partsEsc(o.paymentMethod)} ${o.providerTransactionId ? `&bull; Provider TX: <span class="font-mono text-emerald-300">${partsEsc(o.providerTransactionId)}</span>` : ''}</p>
            <p class="text-slate-400">Verified Seller: <strong class="text-sky-400">${partsEsc(o.sellerName || 'Verified Parts Partner')}</strong></p>
          </div>
          <div class="text-right font-mono font-black text-lg text-amber-400">
            $${Number(o.quoteBreakdown?.totalUsd || o.subtotal || o.price || 0).toFixed(2)}
            ${o.quoteBreakdown?.currency && o.quoteBreakdown.currency !== 'USD' ? `<span class="block text-[10px] text-slate-400 font-normal">&approx; ${partsEsc(o.quoteBreakdown.currency)} ${formatNumber(Math.round(o.quoteBreakdown.totalLocal || 0))}</span>` : ''}
          </div>
        </div>

        ${o.refundReason ? `<div class="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/30 text-rose-200"><strong>Refund / Dispute Note:</strong> ${partsEsc(o.refundReason)}</div>` : ''}

        <div class="flex flex-wrap items-center gap-2 pt-2">
          <button type="button" onclick="openOrderReceiptModal('${partsEsc(o.id)}')" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold transition-colors">
            View Transaction Receipt
          </button>
          ${canCancel ? `
            <button type="button" onclick="buyerCancelPartOrder('${partsEsc(o.id)}')" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white font-bold transition-colors">
              Cancel Order
            </button>
          ` : ''}
          ${canConfirmDelivery ? `
            <button type="button" onclick="buyerConfirmDeliveryReleaseEscrow('${partsEsc(o.id)}')" class="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold transition-colors">
              ${confirmBtnLabel}
            </button>
          ` : ''}
          ${canRequestRefund ? `
            <button type="button" onclick="buyerRequestPartRefund('${partsEsc(o.id)}')" class="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/40 font-bold transition-colors">
              Request Refund / Dispute
            </button>
          ` : ''}
          ${(isReleased || status.includes('Delivered')) && !o.reviewed ? `
            <button type="button" onclick="buyerLeavePartReview('${partsEsc(o.id)}')" class="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/40 font-bold transition-colors">
              Rate Product &amp; Seller
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function openOrderReceiptModal(orderId) {
  const order = (appState.partOrders || []).find(o => o.id === orderId);
  const el = document.getElementById('part-receipt-modal-content');
  if (!order || !el) return;
  const qb = order.quoteBreakdown || {
    itemsSubtotalUsd: Number(order.subtotal || order.price || 0),
    shippingFeeUsd: 0,
    gatewayFeeUsd: 0,
    fxConversionFeeUsd: 0,
    vatPct: 0,
    estimatedTaxVatUsd: 0,
    totalUsd: Number(order.subtotal || order.price || 0),
    currency: order.currency || 'USD',
    fxRateUsd: 1,
    totalLocal: Number(order.subtotal || order.price || 0)
  };
  el.innerHTML = `
    <div class="space-y-4 text-xs">
      <div class="flex justify-between items-start border-b border-slate-800 pb-3">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider text-sky-400">Auditable Transaction Record</span>
          <h3 class="text-lg font-black text-white heading-font mt-0.5">${partsEsc(order.trackingCode || order.id)}</h3>
          <p class="text-slate-400">${new Date(order.createdAt).toLocaleString()}</p>
        </div>
        <span class="px-2.5 py-1 rounded-full bg-slate-950 border border-slate-700 text-amber-300 font-bold">${partsEsc(order.paymentStatus || order.escrowStatus)}</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
        <div>
          <span class="text-[10px] text-slate-500 uppercase font-bold block">Buyer &amp; Destination</span>
          <p class="text-white font-bold">${partsEsc(order.customerName)}</p>
          <p class="text-slate-400">${partsEsc(order.customerEmail)} &bull; ${partsEsc(order.phone || order.customerPhone)}</p>
          <p class="text-slate-400">${partsEsc(order.address)}, ${partsEsc(order.city)}, ${partsEsc(order.country)}</p>
        </div>
        <div>
          <span class="text-[10px] text-slate-500 uppercase font-bold block">Verified Seller &amp; Carrier</span>
          <p class="text-sky-300 font-bold">${partsEsc(order.sellerName)}</p>
          <p class="text-slate-400">Carrier: ${partsEsc(order.shippingCarrier || 'Standard Courier')}</p>
          <p class="text-slate-400">Provider TX: <span class="font-mono text-emerald-300">${partsEsc(order.providerTransactionId || order.providerSessionId || 'None (COD / Direct Seller Request)')}</span></p>
        </div>
      </div>

      <div class="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-1.5">
        <div class="flex justify-between text-slate-300"><span>Items Subtotal (USD):</span><span class="font-mono">$${Number(qb.itemsSubtotalUsd).toFixed(2)}</span></div>
        <div class="flex justify-between text-slate-300"><span>Shipping Charge:</span><span class="font-mono">$${Number(qb.shippingFeeUsd || 0).toFixed(2)}</span></div>
        <div class="flex justify-between text-slate-300"><span>Gateway Fee:</span><span class="font-mono">$${Number(qb.gatewayFeeUsd || 0).toFixed(2)}</span></div>
        <div class="flex justify-between text-slate-300"><span>FX Conversion Fee:</span><span class="font-mono">$${Number(qb.fxConversionFeeUsd || 0).toFixed(2)}</span></div>
        <div class="flex justify-between text-slate-300"><span>Est. Tax / VAT (${Number(qb.vatPct || 0)}%):</span><span class="font-mono">$${Number(qb.estimatedTaxVatUsd || 0).toFixed(2)}</span></div>
        <div class="flex justify-between pt-2 border-t border-slate-800 font-black text-amber-400 text-sm">
          <span>Total Amount:</span>
          <span class="font-mono">$${Number(qb.totalUsd).toFixed(2)} (${partsEsc(qb.currency)} ${formatNumber(Math.round(qb.totalLocal || qb.totalUsd))})</span>
        </div>
      </div>

      ${Array.isArray(order.auditTrail) && order.auditTrail.length ? `
        <div class="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1">
          <span class="text-[10px] text-slate-500 uppercase font-bold block mb-1">Compliance &amp; Audit Timeline</span>
          ${order.auditTrail.map(a => `<div class="text-[11px] text-slate-300 font-mono">${partsEsc(new Date(a.ts).toLocaleString())} — ${partsEsc(a.event)} (${partsEsc(a.actor || 'System')})</div>`).join('')}
        </div>
      ` : ''}

      <button type="button" onclick="window.print()" class="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase tracking-wider">Print / Save Transaction Receipt</button>
    </div>
  `;
  openModal('modal-part-receipt');
}

async function buyerCancelPartOrder(orderId) {
  const order = (appState.partOrders || []).find(o => o.id === orderId);
  if (!order) return;
  const reason = prompt('Optional reason for cancelling this spare part order:', 'Ordered wrong fitment / changed mind.');
  if (reason === null) return;

  order.orderStatus = 'Cancelled by Buyer';
  order.status = 'Cancelled by Buyer';
  order.escrowStatus = 'Refunded to Buyer';
  order.cancellationReason = reason.trim();
  order.updatedAt = new Date().toISOString();

  // Restore inventory cleanly
  const items = Array.isArray(order.items) && order.items.length ? order.items : [{ partId: order.partId, qty: 1 }];
  for (const it of items) {
    const part = (appState.parts || []).find(p => p.id === it.partId);
    if (part) {
      part.inStock = getPartStock(part) + Number(it.qty || 1);
      part.stock = part.inStock;
      if (typeof sbSaveSparePart === 'function') await sbSaveSparePart(part);
    }
  }
  if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('order', order);
  persistPartsMarketplaceLocalState();
  renderSpareParts();
  renderPartOrdersModal();
  if (typeof renderAdminPartsHub === 'function' && appState.isOwnerAuthenticated) renderAdminPartsHub();
  showToast('Order Cancelled', `Order ${order.trackingCode} cancelled cleanly and stock restored.`, 'info');
}

async function buyerConfirmDeliveryReleaseEscrow(orderId) {
  const order = (appState.partOrders || []).find(o => o.id === orderId);
  if (!order) return;

  const hasProviderTx = Boolean(order.providerTransactionId && order.paymentProvider && order.paymentProvider !== 'cod' && order.paymentProvider !== 'direct_request');
  if (hasProviderTx) {
    const apiRes = await fetch('/api/global-escrow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ action: 'release-escrow', order })
    }).then(r => r.json().catch(() => ({}))).catch(() => ({}));
    if (!apiRes?.ok) {
      showToast('Gateway Release Failed', apiRes?.message || 'Licensed provider capture/release failed. Cannot mark escrow released without provider proof.', 'error');
      return;
    }
    order.escrowStatus = 'Released via Licensed Provider';
    order.orderStatus = 'Delivered & Escrow Disbursed';
  } else {
    order.escrowStatus = order.paymentProvider === 'cod'
      ? 'COD Handover Confirmed (No Online Escrow)'
      : 'Direct Order Completed (No Online Escrow)';
    order.orderStatus = 'Delivered & Completed';
  }

  order.buyerConfirmed = true;
  order.status = order.orderStatus;
  order.auditTrail = [...(order.auditTrail || []), { ts: new Date().toISOString(), event: 'BUYER_CONFIRMED_DELIVERY', actor: order.customerName }];
  order.updatedAt = new Date().toISOString();

  const seller = getPartSellerById(order.sellerId);
  if (seller) {
    seller.completedOrders = Number(seller.completedOrders || 0) + 1;
    if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('seller', seller);
  }
  if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('order', order);
  fetch('/api/global-escrow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'record-audit', eventType: 'BUYER_DELIVERY_CONFIRMED', details: { orderId: order.id, trackingCode: order.trackingCode, actor: order.customerName } })
  }).catch(() => null);
  persistPartsMarketplaceLocalState();
  renderPartOrdersModal();
  if (typeof renderPartsSellerPortal === 'function') renderPartsSellerPortal();
  if (typeof renderAdminPartsHub === 'function' && appState.isOwnerAuthenticated) renderAdminPartsHub();
  showToast('Delivery Confirmed!', hasProviderTx ? 'Licensed payment provider release executed cleanly.' : 'COD / Direct delivery recorded cleanly.', 'success');
}

async function buyerRequestPartRefund(orderId) {
  const order = (appState.partOrders || []).find(o => o.id === orderId);
  if (!order) return;
  const reason = prompt('Describe why you are requesting a refund (e.g. damaged part, wrong compatibility, did not arrive):', 'Part fitment did not match description.');
  if (!reason || !reason.trim()) return;

  order.orderStatus = 'Refund Requested (Under Admin Review)';
  order.status = 'Refund Requested (Under Admin Review)';
  order.escrowStatus = 'Dispute Hold';
  order.refundReason = reason.trim();
  order.updatedAt = new Date().toISOString();

  if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('order', order);
  persistPartsMarketplaceLocalState();
  renderPartOrdersModal();
  if (typeof renderAdminPartsHub === 'function' && appState.isOwnerAuthenticated) renderAdminPartsHub();
  showToast('Escrow Frozen & Refund Requested', 'Payment is held in Dispute Escrow while Desi Hood Cars Admin reviews your refund.', 'info');
}

async function buyerLeavePartReview(orderId) {
  const order = (appState.partOrders || []).find(o => o.id === orderId);
  if (!order) return;
  const ratingStr = prompt('Rate your genuine part & seller experience (1 to 5 stars):', '5');
  if (ratingStr === null) return;
  const rating = Math.min(5, Math.max(1, parseInt(ratingStr, 10) || 5));
  const comment = prompt('Write a short honest review:', 'Genuine OEM quality, packaged safely and delivered fast.');
  if (comment === null) return;

  const review = {
    id: 'prev-' + Date.now(),
    partId: order.partId,
    sellerId: order.sellerId,
    orderId: order.id,
    buyerName: order.customerName || 'Verified Buyer',
    rating,
    comment: comment.trim(),
    createdAt: new Date().toISOString()
  };
  order.reviewed = true;
  appState.partReviews = [review, ...(appState.partReviews || [])];

  const seller = getPartSellerById(order.sellerId);
  if (seller) {
    const sellerRevs = appState.partReviews.filter(r => r.sellerId === seller.id);
    seller.reviewsCount = sellerRevs.length;
    seller.rating = Number((sellerRevs.reduce((s, r) => s + r.rating, 0) / Math.max(1, sellerRevs.length)).toFixed(2));
    if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('seller', seller);
  }
  const part = (appState.parts || []).find(p => p.id === order.partId);
  if (part) {
    const partRevs = appState.partReviews.filter(r => r.partId === part.id);
    part.reviewsCount = partRevs.length;
    part.rating = Number((partRevs.reduce((s, r) => s + r.rating, 0) / Math.max(1, partRevs.length)).toFixed(2));
    if (typeof sbSaveSparePart === 'function') await sbSaveSparePart(part);
  }
  if (typeof sbSavePartsMarketplaceRecord === 'function') {
    await sbSavePartsMarketplaceRecord('review', review);
    await sbSavePartsMarketplaceRecord('order', order);
  }
  persistPartsMarketplaceLocalState();
  renderSpareParts();
  renderPartOrdersModal();
  showToast('Review Published!', 'Your verified buyer review is live.', 'success');
}

// ==========================================
// CUSTOMER PROTECTION POLICIES & FRAUD REPORTING
// ==========================================
function openPartsPolicyModal() {
  openModal('modal-parts-policy');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function openReportModal(targetType, targetId, targetName, sellerId) {
  document.getElementById('report-target-type').value = targetType;
  document.getElementById('report-target-id').value = targetId;
  document.getElementById('report-seller-id').value = sellerId || '';
  document.getElementById('report-target-label').textContent = `${targetType === 'seller' ? 'Seller Shop' : 'Spare Part Listing'}: ${targetName}`;
  openModal('modal-report-part');
}

async function handlePartReportSubmit(e) {
  e.preventDefault();
  initSparePartsMarketplaceState();
  const targetType = document.getElementById('report-target-type').value;
  const targetId = document.getElementById('report-target-id').value;
  const sellerId = document.getElementById('report-seller-id').value;
  const reporterName = document.getElementById('report-name').value.trim();
  const reporterEmail = document.getElementById('report-email').value.trim();
  const reason = document.getElementById('report-reason').value;
  const details = document.getElementById('report-details').value.trim();
  const targetName = document.getElementById('report-target-label').textContent;

  const report = {
    id: 'prep-' + Date.now(),
    targetType,
    targetId,
    targetName,
    sellerId,
    reporterName,
    reporterEmail,
    reason,
    details,
    status: 'Open',
    createdAt: new Date().toISOString()
  };

  appState.partReports.unshift(report);
  if (typeof sbSavePartsMarketplaceRecord === 'function') {
    await sbSavePartsMarketplaceRecord('report', report);
  }
  persistPartsMarketplaceLocalState();
  e.target.reset();
  closeModal('modal-report-part');
  if (typeof renderAdminPartsHub === 'function' && appState.isOwnerAuthenticated) renderAdminPartsHub();
  showToast('Fraud Report Submitted', 'Thank you. Our Trust & Safety team has logged this report for immediate review.', 'success');
}

// ==========================================
// STRICT OFFICIAL SELLER VERIFICATION & SHOP PORTAL
// ==========================================
function openPartsSellerPortalEntry() {
  initSparePartsMarketplaceState();
  if (isOfficialPartsSellerAllowed()) {
    switchView('parts-seller-portal');
    renderPartsSellerPortal();
    return;
  }
  switchPartsSellerAuthTab('login');
  openModal('modal-parts-seller-auth');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function switchPartsSellerAuthTab(tab) {
  const loginPanel = document.getElementById('ps-auth-login-panel');
  const applyPanel = document.getElementById('ps-auth-apply-panel');
  const loginTabBtn = document.getElementById('ps-tab-login-btn');
  const applyTabBtn = document.getElementById('ps-tab-apply-btn');
  if (!loginPanel || !applyPanel) return;

  const isLogin = tab === 'login';
  loginPanel.classList.toggle('hidden', !isLogin);
  applyPanel.classList.toggle('hidden', isLogin);
  if (loginTabBtn) loginTabBtn.className = isLogin ? 'flex-1 py-2.5 rounded-xl text-xs font-extrabold bg-amber-500 text-slate-950' : 'flex-1 py-2.5 rounded-xl text-xs font-bold bg-slate-900 text-slate-300 border border-slate-800';
  if (applyTabBtn) applyTabBtn.className = !isLogin ? 'flex-1 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-500 text-slate-950' : 'flex-1 py-2.5 rounded-xl text-xs font-bold bg-slate-900 text-slate-300 border border-slate-800';
}

function toggleAuthorizedDealerProofField() {
  const bType = document.getElementById('ps-reg-business-type')?.value || '';
  const authWrap = document.getElementById('ps-reg-auth-proof-wrapper');
  const blockedNote = document.getElementById('ps-reg-ineligible-warning');
  const submitBtn = document.getElementById('ps-reg-submit-btn');

  const isBlockedRole = /customer|broker|reseller|individual/i.test(bType);
  if (blockedNote) blockedNote.classList.toggle('hidden', !isBlockedRole);
  if (submitBtn) submitBtn.disabled = isBlockedRole;
  if (authWrap) authWrap.classList.toggle('hidden', bType !== 'Authorized Parts Dealer');
}

async function handleSellerPhotoUpload(inputEl, targetKey, previewId) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  const dataUri = await compressPartsFileToDataUri(file, 760, 0.72);
  if (!dataUri) {
    showToast('Photo Error', 'Could not read selected image file.', 'error');
    return;
  }
  partsMarketState[targetKey] = dataUri;
  const img = document.getElementById(previewId);
  if (img) {
    img.src = dataUri;
    img.classList.remove('hidden');
  }
}

async function handleSendSellerOtp() {
  const phoneEl = document.getElementById('ps-reg-phone');
  const phone = (phoneEl?.value || '').trim();
  const statusEl = document.getElementById('ps-otp-status-box');
  if (!phone || phone.replace(/\D/g, '').length < 10) {
    showToast('Valid Mobile Required', 'Enter your business mobile number with country/city code (e.g. +923001234567).', 'error');
    return;
  }
  const btn = document.getElementById('ps-send-otp-btn');
  if (btn) btn.disabled = true;
  try {
    const res = await callSparePartsApi({ action: 'send-otp', phone });
    if (res.networkFallback) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      partsMarketState.otpPhone = phone;
      partsMarketState.otpChallengeToken = 'LOCAL:' + code;
      if (statusEl) {
        statusEl.classList.remove('hidden');
        statusEl.innerHTML = `Local Preview OTP Ready: <strong class="font-mono text-white text-sm tracking-widest">${code}</strong>`;
      }
    } else if (!res.ok) {
      showToast('OTP Error', res.message || 'Could not generate OTP.', 'error');
      return;
    } else {
      partsMarketState.otpPhone = res.phone || phone;
      partsMarketState.otpChallengeToken = res.challengeToken || '';
      if (statusEl) {
        statusEl.classList.remove('hidden');
        statusEl.innerHTML = res.previewOtpCode
          ? `Verification Code (Sandbox SMS): <strong class="font-mono text-white text-sm tracking-widest bg-black/50 px-2 py-0.5 rounded">${res.previewOtpCode}</strong> — enter below to verify.`
          : `SMS OTP sent to <strong>${partsEsc(res.phone)}</strong>. Enter 6-digit code below.`;
      }
    }
    const verifyRow = document.getElementById('ps-otp-verify-row');
    if (verifyRow) verifyRow.classList.remove('hidden');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleVerifySellerOtp() {
  const phone = partsMarketState.otpPhone || (document.getElementById('ps-reg-phone')?.value || '').trim();
  const code = (document.getElementById('ps-reg-otp-code')?.value || '').trim();
  const badge = document.getElementById('ps-otp-verified-badge');

  if (!/^\d{6}$/.test(code)) {
    showToast('Invalid OTP', 'Enter the 6-digit numeric OTP code.', 'error');
    return;
  }

  const res = await callSparePartsApi({
    action: 'verify-otp',
    phone,
    code,
    challengeToken: partsMarketState.otpChallengeToken
  });

  if (res.networkFallback) {
    if (partsMarketState.otpChallengeToken !== 'LOCAL:' + code) {
      showToast('Wrong OTP', 'Incorrect 6-digit code.', 'error');
      return;
    }
    partsMarketState.otpVerifiedPhone = phone;
    partsMarketState.otpVerifiedProof = 'LOCAL_OK:' + phone;
  } else if (!res.ok) {
    showToast('OTP Verification Failed', res.message || 'Invalid or expired OTP.', 'error');
    return;
  } else {
    partsMarketState.otpVerifiedPhone = res.phone || phone;
    partsMarketState.otpVerifiedProof = res.verifiedOtpProof || '';
  }

  if (badge) badge.classList.remove('hidden');
  showToast('Mobile Verified!', `${partsMarketState.otpVerifiedPhone} verified via OTP.`, 'success');
}

async function handlePartsSellerApplySubmit(e) {
  e.preventDefault();
  initSparePartsMarketplaceState();
  const errBox = document.getElementById('ps-apply-feedback');
  const setErr = (type, msg) => {
    if (!errBox) return;
    if (!msg) { errBox.className = 'hidden'; errBox.textContent = ''; return; }
    errBox.className = `p-3.5 rounded-xl border text-xs font-semibold ${type === 'success' ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200' : 'bg-rose-950/70 border-rose-500/50 text-rose-200'}`;
    errBox.textContent = msg;
  };
  setErr('', '');

  const businessType = document.getElementById('ps-reg-business-type').value;
  if (/customer|broker|reseller|individual/i.test(businessType)) {
    const msg = 'Strict Eligibility Violation: Ordinary customers, brokers, and unverified resellers cannot register as Spare Parts Sellers.';
    setErr('error', msg);
    showToast('Application Blocked', msg, 'error');
    return;
  }

  const phone = (document.getElementById('ps-reg-phone').value || '').trim();
  if (!partsMarketState.otpVerifiedProof) {
    const msg = 'Mandatory Step: Verify your business mobile number via 6-digit OTP first.';
    setErr('error', msg);
    showToast('OTP Required', msg, 'error');
    return;
  }
  if (!partsMarketState.shopPhotoData || !partsMarketState.docPhotoData) {
    const msg = 'Mandatory Uploads: Upload both your Physical Shop Front Photograph AND CNIC / Business Registration Document.';
    setErr('error', msg);
    showToast('Documents Missing', msg, 'error');
    return;
  }

  const payload = {
    action: 'apply-seller',
    businessType,
    businessName: document.getElementById('ps-reg-business-name').value.trim(),
    ownerName: document.getElementById('ps-reg-owner-name').value.trim(),
    cnicOrRegNumber: document.getElementById('ps-reg-cnic').value.trim(),
    authorizationRef: document.getElementById('ps-reg-auth-ref')?.value.trim() || '',
    email: document.getElementById('ps-reg-email').value.trim().toLowerCase(),
    phone: partsMarketState.otpVerifiedPhone || phone,
    whatsapp: document.getElementById('ps-reg-whatsapp')?.value.trim() || phone,
    country: document.getElementById('ps-reg-country').value,
    city: document.getElementById('ps-reg-city').value.trim(),
    shopAddress: document.getElementById('ps-reg-address').value.trim(),
    password: document.getElementById('ps-reg-password').value,
    confirmPassword: document.getElementById('ps-reg-confirm-password').value,
    verifiedOtpProof: partsMarketState.otpVerifiedProof,
    shopPhoto: partsMarketState.shopPhotoData,
    verificationDocPhoto: partsMarketState.docPhotoData,
    authorizationDocPhoto: partsMarketState.authDocPhotoData || ''
  };

  const apiRes = await callSparePartsApi(payload);
  let passwordHash = '';
  if (apiRes.networkFallback) {
    if (typeof validateDealerPasswordRules === 'function') {
      const check = validateDealerPasswordRules(payload.password, payload.confirmPassword);
      if (!check.ok) { setErr('error', check.message); return; }
    }
    passwordHash = typeof pbkdf2HashFallback === 'function' ? await pbkdf2HashFallback(payload.password) : 'local';
  } else if (!apiRes.ok) {
    setErr('error', apiRes.message || 'Verification failed.');
    showToast('Verification Failed', apiRes.message || 'Check all required seller fields.', 'error');
    return;
  } else {
    passwordHash = apiRes.passwordHash || '';
  }

  const newSeller = {
    id: 'psel-' + Date.now(),
    businessName: payload.businessName,
    ownerName: payload.ownerName,
    businessType: payload.businessType,
    email: payload.email,
    passwordHash,
    phone: payload.phone,
    whatsapp: payload.whatsapp,
    otpVerified: true,
    cnicOrRegNumber: payload.cnicOrRegNumber,
    authorizationRef: payload.authorizationRef,
    country: payload.country,
    city: payload.city,
    shopAddress: payload.shopAddress,
    shopPhoto: payload.shopPhoto,
    verificationDocPhoto: payload.verificationDocPhoto,
    authorizationDocPhoto: payload.authorizationDocPhoto,
    status: 'pending',
    officialBadge: false,
    rejectionReason: '',
    rating: 5.0,
    reviewsCount: 0,
    completedOrders: 0,
    createdAt: new Date().toISOString()
  };

  appState.partSellers.unshift(newSeller);
  if (typeof sbSavePartsMarketplaceRecord === 'function') {
    await sbSavePartsMarketplaceRecord('seller', newSeller);
  }
  persistPartsMarketplaceLocalState();
  if (typeof renderAdminPartsHub === 'function' && appState.isOwnerAuthenticated) renderAdminPartsHub();

  e.target.reset();
  partsMarketState.otpVerifiedProof = '';
  partsMarketState.shopPhotoData = '';
  partsMarketState.docPhotoData = '';
  partsMarketState.authDocPhotoData = '';
  document.getElementById('ps-otp-verified-badge')?.classList.add('hidden');
  document.getElementById('ps-otp-verify-row')?.classList.add('hidden');
  document.getElementById('ps-otp-status-box')?.classList.add('hidden');
  setErr('success', `Application submitted for "${newSeller.businessName}"! Status: PENDING MANUAL ADMIN APPROVAL. You cannot list parts until Desi Hood Cars Admin verifies your CNIC, shop photos, and business documents.`);
  showToast('Seller Application Submitted', 'Pending manual Admin verification before publishing is enabled.', 'success');
}

async function handlePartsSellerLoginSubmit(e) {
  e.preventDefault();
  initSparePartsMarketplaceState();
  const feedback = document.getElementById('ps-login-feedback');
  const setFb = (type, msg) => {
    if (!feedback) return;
    if (!msg) { feedback.className = 'hidden'; feedback.textContent = ''; return; }
    feedback.className = `p-3 rounded-xl border text-xs font-semibold ${type === 'success' ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200' : 'bg-rose-950/70 border-rose-500/50 text-rose-200'}`;
    feedback.textContent = msg;
  };
  setFb('', '');

  const email = (document.getElementById('ps-login-email')?.value || '').trim().toLowerCase();
  const password = document.getElementById('ps-login-password')?.value || '';
  const apiRes = await callSparePartsApi({ action: 'login-seller', email, password });

  if (!apiRes.ok) {
    setFb('error', apiRes.message || 'Sign in denied. Only Admin-approved Official Sellers may enter.');
    showToast('Seller Access Restricted', apiRes.message || 'Unable to sign in.', 'error');
    return;
  }

  savePartsSellerSession(apiRes.token, apiRes.seller);
  closeModal('modal-parts-seller-auth');
  switchView('parts-seller-portal');
  renderPartsSellerPortal();
  showToast('Official Seller Signed In!', `Welcome back, ${apiRes.seller.businessName}.`, 'success');
}

function logoutPartsSellerPortal() {
  savePartsSellerSession('', null);
  switchView('spare-parts');
  showToast('Seller Signed Out', 'Your Official Spare Parts Seller session is closed.', 'info');
}

// ==========================================
// VERIFIED SELLER PORTAL & SHOP MANAGEMENT
// ==========================================
function renderPartsSellerPortal() {
  initSparePartsMarketplaceState();
  const seller = partsMarketState.currentSeller || loadPartsSellerSession();
  const gate = document.getElementById('parts-seller-portal-locked');
  const dash = document.getElementById('parts-seller-portal-unlocked');
  if (!gate || !dash) return;

  const effectiveSeller = seller || (appState.isOwnerAuthenticated ? getPartSellersPool().find(s => s.status === 'approved') : null);
  if (!effectiveSeller || effectiveSeller.status !== 'approved') {
    gate.classList.remove('hidden');
    dash.classList.add('hidden');
    return;
  }

  gate.classList.add('hidden');
  dash.classList.remove('hidden');

  const nameEl = document.getElementById('ps-dash-shop-name');
  const metaEl = document.getElementById('ps-dash-shop-meta');
  if (nameEl) nameEl.textContent = effectiveSeller.businessName;
  if (metaEl) metaEl.textContent = `${effectiveSeller.businessType} • ${effectiveSeller.city} • CNIC/Reg Verified`;

  const myParts = (appState.parts || []).filter(p => p.sellerId === effectiveSeller.id);
  const myOrders = (appState.partOrders || []).filter(o => o.sellerId === effectiveSeller.id);
  const heldEscrow = myOrders.filter(o => o.escrowStatus === 'Held in Escrow' || o.escrowStatus === 'Dispute Hold').reduce((s, o) => s + Number(o.subtotal || o.price || 0), 0);
  const releasedEscrow = myOrders.filter(o => o.escrowStatus === 'Released to Seller').reduce((s, o) => s + Number(o.subtotal || o.price || 0), 0);

  const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setT('ps-stat-parts-count', myParts.length);
  setT('ps-stat-orders-count', myOrders.length);
  setT('ps-stat-escrow-held', formatCurrency(heldEscrow));
  setT('ps-stat-escrow-released', formatCurrency(releasedEscrow));

  const invList = document.getElementById('ps-dash-inventory-list');
  if (invList) {
    invList.innerHTML = myParts.length ? myParts.map(p => `
      <div class="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div class="flex items-center space-x-3">
          <img src="${partsEsc(p.image)}" alt="" class="w-16 h-12 rounded-xl object-cover border border-slate-700 shrink-0">
          <div>
            <div class="flex flex-wrap items-center gap-1.5">
              <strong class="text-white text-sm">${partsEsc(p.name)}</strong>
              <span class="px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${p.moderationStatus === 'flagged' ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}">${partsEsc(p.moderationStatus || 'approved')}</span>
            </div>
            <p class="text-slate-400 mt-0.5">${formatCurrency(p.price)} &bull; Stock: ${getPartStock(p)} &bull; ${partsEsc(p.make || '')} ${partsEsc(p.model || '')}</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" onclick="restockSellerPart('${partsEsc(p.id)}')" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold">+5 Stock</button>
          <button type="button" onclick="deleteSellerPart('${partsEsc(p.id)}')" class="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold">Delete</button>
        </div>
      </div>
    `).join('') : '<div class="p-8 rounded-2xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">No spare parts listed in your shop yet. Click "+ List New Spare Part" above!</div>';
  }

  const ordList = document.getElementById('ps-dash-orders-list');
  if (ordList) {
    ordList.innerHTML = myOrders.length ? myOrders.map(o => `
      <div class="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
        <div class="flex flex-wrap justify-between items-center gap-2">
          <strong class="font-mono text-amber-400">${partsEsc(o.trackingCode || o.id)}</strong>
          <span class="px-2.5 py-0.5 rounded-full bg-slate-800 text-emerald-300 font-bold">${partsEsc(o.orderStatus || o.status)} &bull; Escrow: ${partsEsc(o.escrowStatus)}</span>
        </div>
        <p class="text-white font-bold">${partsEsc(o.partName)} — ${formatCurrency(o.subtotal || o.price || 0)}</p>
        <p class="text-slate-400">Ship To: ${partsEsc(o.customerName)} (${partsEsc(o.customerPhone || o.phone)}) — ${partsEsc(o.address)}, ${partsEsc(o.city)}, ${partsEsc(o.country)}</p>
        <div class="flex flex-wrap gap-2 pt-1">
          <button type="button" onclick="sellerUpdatePartOrderStatus('${partsEsc(o.id)}', 'Processing by Verified Seller')" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold">Mark Processing</button>
          <button type="button" onclick="sellerUpdatePartOrderStatus('${partsEsc(o.id)}', 'Dispatched via Tracked Courier')" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold">Mark Dispatched</button>
          <button type="button" onclick="sellerUpdatePartOrderStatus('${partsEsc(o.id)}', 'Delivered (Awaiting Buyer Confirmation)')" class="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 font-bold">Mark Delivered</button>
        </div>
      </div>
    `).join('') : '<div class="p-8 rounded-2xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">No incoming part orders yet.</div>';
  }
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function sellerUpdatePartOrderStatus(orderId, nextStatus) {
  const order = (appState.partOrders || []).find(o => o.id === orderId);
  if (!order) return;
  order.orderStatus = nextStatus;
  order.status = nextStatus;
  order.updatedAt = new Date().toISOString();
  if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('order', order);
  persistPartsMarketplaceLocalState();
  renderPartsSellerPortal();
  if (typeof renderAdminPartsHub === 'function' && appState.isOwnerAuthenticated) renderAdminPartsHub();
  showToast('Order Updated', `Order ${order.trackingCode} updated to "${nextStatus}".`, 'success');
}

async function restockSellerPart(partId) {
  const part = (appState.parts || []).find(p => p.id === partId);
  if (!part) return;
  part.inStock = getPartStock(part) + 5;
  part.stock = part.inStock;
  if (typeof sbSaveSparePart === 'function') await sbSaveSparePart(part);
  persistPartsMarketplaceLocalState();
  renderPartsSellerPortal();
  renderSpareParts();
  showToast('Restocked', `${part.name} stock updated to ${part.inStock} units.`, 'success');
}

async function deleteSellerPart(partId) {
  if (!confirm('Remove this spare part listing from the marketplace?')) return;
  appState.parts = (appState.parts || []).filter(p => p.id !== partId);
  if (typeof sbDeleteSparePart === 'function') await sbDeleteSparePart(partId);
  persistPartsMarketplaceLocalState();
  renderPartsSellerPortal();
  renderSpareParts();
  if (typeof renderAdminPartsHub === 'function' && appState.isOwnerAuthenticated) renderAdminPartsHub();
  showToast('Part Removed', 'Spare part deleted from Supabase & storefront.', 'info');
}

function openAddPartModal() {
  initSparePartsMarketplaceState();
  if (!isOfficialPartsSellerAllowed()) {
    showToast('Official Verification Required', 'Only Admin-approved Official Spare Parts Sellers can list parts.', 'info');
    openPartsSellerPortalEntry();
    return;
  }
  partsMarketState.partUploadPhotos = [];
  const form = document.getElementById('part-listing-form');
  if (form) form.reset();
  const prevStrip = document.getElementById('part-form-photos-preview');
  if (prevStrip) prevStrip.innerHTML = '';
  openModal('modal-add-part');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function handlePartPhotosUpload(inputEl) {
  const files = Array.from(inputEl?.files || []).slice(0, 4);
  if (!files.length) return;
  const compressedList = [];
  for (const f of files) {
    const uri = await compressPartsFileToDataUri(f, 840, 0.72);
    if (uri) compressedList.push(uri);
  }
  partsMarketState.partUploadPhotos = [...(partsMarketState.partUploadPhotos || []), ...compressedList].slice(0, 4);
  const strip = document.getElementById('part-form-photos-preview');
  if (strip) {
    strip.innerHTML = partsMarketState.partUploadPhotos.map(src => `<img src="${partsEsc(src)}" class="w-16 h-12 rounded-xl object-cover border border-amber-500/40">`).join('');
  }
  inputEl.value = '';
}

async function handlePartSubmit(e) {
  e.preventDefault();
  initSparePartsMarketplaceState();
  if (!isOfficialPartsSellerAllowed()) {
    showToast('Unauthorized', 'Only Official Verified Sellers approved by Admin may publish spare parts.', 'error');
    return;
  }
  const activeSeller = partsMarketState.currentSeller || (appState.isOwnerAuthenticated ? getPartSellersPool().find(s => s.status === 'approved') : null);
  if (!activeSeller) {
    showToast('No Verified Shop Active', 'Approve an official parts seller first.', 'error');
    return;
  }

  const name = document.getElementById('part-form-name').value.trim();
  const category = document.getElementById('part-form-category').value;
  const price = parseFloat(document.getElementById('part-form-price').value);
  const partNumber = document.getElementById('part-form-number').value.trim() || 'OEM-' + Math.floor(1000 + Math.random() * 9000);
  const condition = document.getElementById('part-form-condition').value;
  const vehicleType = document.getElementById('part-form-vehicle-type')?.value || 'Car & SUV';
  const make = document.getElementById('part-form-make')?.value.trim() || 'Universal';
  const model = document.getElementById('part-form-model')?.value.trim() || 'Car / SUV';
  const yearFrom = parseInt(document.getElementById('part-form-year-from')?.value || '2015', 10);
  const yearTo = parseInt(document.getElementById('part-form-year-to')?.value || '2026', 10);
  const stock = Math.max(1, parseInt(document.getElementById('part-form-stock')?.value || '5', 10));
  const compatibility = document.getElementById('part-form-compatibility').value.trim();
  const description = document.getElementById('part-form-description').value.trim() || 'Genuine certified automotive spare part.';
  const photos = partsMarketState.partUploadPhotos.length
    ? partsMarketState.partUploadPhotos
    : [typeof SAMPLE_PART_IMAGES !== 'undefined' ? SAMPLE_PART_IMAGES[0] : 'https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&w=800&q=80'];

  const fraudEval = await callSparePartsApi({
    action: 'evaluate-part',
    part: { name, description, price, compatibility },
    seller: activeSeller
  });
  const moderationStatus = fraudEval.ok && fraudEval.moderationStatus ? fraudEval.moderationStatus : 'approved';
  const moderationReasons = Array.isArray(fraudEval.reasons) ? fraudEval.reasons : [];

  const newPart = {
    id: 'part-' + Date.now(),
    sellerId: activeSeller.id,
    verifiedSeller: activeSeller.status === 'approved' && Boolean(activeSeller.officialBadge),
    country: activeSeller.country || 'PK',
    city: activeSeller.city || '',
    sellerName: activeSeller.businessName,
    sellerPhone: activeSeller.phone,
    sellerWhatsapp: activeSeller.whatsapp || activeSeller.phone,
    vehicleType,
    make,
    model,
    yearFrom,
    yearTo,
    name,
    category,
    price,
    partNumber,
    condition,
    compatibility,
    image: photos[0],
    images: photos,
    description,
    warranty: '1 Year Performance & Fitment Warranty',
    returnPolicy: '7-Day Verified Seller Return Policy',
    moderationStatus,
    moderationReasons,
    featured: false,
    inStock: stock,
    stock,
    rating: activeSeller.rating || 5.0,
    reviewsCount: 0,
    createdAt: new Date().toISOString()
  };

  appState.parts.unshift(newPart);
  if (typeof sbSaveSparePart === 'function') {
    await sbSaveSparePart(newPart);
  }
  persistPartsMarketplaceLocalState();
  closeModal('modal-add-part');
  renderSpareParts();
  renderPartsSellerPortal();
  if (typeof renderAdminPartsHub === 'function' && appState.isOwnerAuthenticated) renderAdminPartsHub();

  if (moderationStatus === 'flagged') {
    showToast('Held for Fraud Review', `"${newPart.name}" was flagged (${moderationReasons.join('; ')}) and held for Admin approval.`, 'warning');
  } else {
    showToast('Spare Part Published!', `"${newPart.name}" saved to Supabase & live in Spare Parts Hub.`, 'success');
  }
}

// ==========================================
// ADMIN CONTROL PANEL FOR SPARE PARTS MARKETPLACE
// ==========================================
function switchAdminPartsSubTab(sub) {
  partsMarketState.adminSubTab = sub;
  renderAdminPartsHub();
}

function renderAdminPartsHub() {
  if (typeof appState === 'undefined' || !appState.isOwnerAuthenticated) return;
  initSparePartsMarketplaceState();
  const container = document.getElementById('owner-parts-hub-container');
  if (!container) return;

  const sellers = getPartSellersPool();
  const pendingSellers = sellers.filter(s => s.status === 'pending');
  const approvedSellers = sellers.filter(s => s.status === 'approved');
  const flaggedParts = (appState.parts || []).filter(p => p.moderationStatus === 'flagged');
  const orders = appState.partOrders || [];
  const reports = (appState.partReports || []).filter(r => r.status !== 'Resolved');
  const totalGmv = orders.filter(o => o.escrowStatus !== 'Refunded to Buyer').reduce((sum, o) => sum + Number(o.subtotal || o.price || 0), 0);

  const sub = partsMarketState.adminSubTab || 'sellers';
  const btnCls = (k) => sub === k
    ? 'px-3.5 py-2 rounded-xl text-xs font-extrabold bg-amber-500 text-slate-950'
    : 'px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700';

  container.innerHTML = `
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-5">
      <div class="p-3.5 rounded-2xl bg-slate-950 border border-amber-500/30">
        <span class="text-[10px] uppercase font-bold text-slate-400">Pending Sellers</span>
        <div class="text-xl font-black text-amber-400 mt-0.5">${pendingSellers.length}</div>
      </div>
      <div class="p-3.5 rounded-2xl bg-slate-950 border border-emerald-500/30">
        <span class="text-[10px] uppercase font-bold text-slate-400">Official Sellers</span>
        <div class="text-xl font-black text-emerald-400 mt-0.5">${approvedSellers.length}</div>
      </div>
      <div class="p-3.5 rounded-2xl bg-slate-950 border border-rose-500/30">
        <span class="text-[10px] uppercase font-bold text-slate-400">Flagged Listings</span>
        <div class="text-xl font-black text-rose-400 mt-0.5">${flaggedParts.length}</div>
      </div>
      <div class="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
        <span class="text-[10px] uppercase font-bold text-slate-400">Parts Orders</span>
        <div class="text-xl font-black text-sky-400 mt-0.5">${orders.length}</div>
      </div>
      <div class="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
        <span class="text-[10px] uppercase font-bold text-slate-400">Open Complaints</span>
        <div class="text-xl font-black text-orange-400 mt-0.5">${reports.length}</div>
      </div>
      <div class="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
        <span class="text-[10px] uppercase font-bold text-slate-400">Parts Sales GMV</span>
        <div class="text-xl font-black text-white mt-0.5">${formatCurrency(totalGmv)}</div>
      </div>
    </div>

    <div class="flex flex-wrap gap-2 mb-5">
      <button type="button" onclick="switchAdminPartsSubTab('sellers')" class="${btnCls('sellers')}">Seller Verification (${sellers.length})</button>
      <button type="button" onclick="switchAdminPartsSubTab('listings')" class="${btnCls('listings')}">Products &amp; Flagged (${(appState.parts || []).length})</button>
      <button type="button" onclick="switchAdminPartsSubTab('orders')" class="${btnCls('orders')}">Orders, Escrow &amp; Refunds (${orders.length})</button>
      <button type="button" onclick="switchAdminPartsSubTab('countries')" class="${btnCls('countries')}">193 Countries &amp; Providers</button>
      <button type="button" onclick="switchAdminPartsSubTab('analytics')" class="${btnCls('analytics')}">Global Sales &amp; Audit Logs</button>
      <button type="button" onclick="switchAdminPartsSubTab('reports')" class="${btnCls('reports')}">Fraud Reports (${(appState.partReports || []).length})</button>
    </div>

    <div id="admin-parts-subpanel" class="space-y-3"></div>
  `;

  const panel = document.getElementById('admin-parts-subpanel');
  if (!panel) return;

  if (sub === 'sellers') {
    panel.innerHTML = sellers.map(s => `
      <div class="glass-panel p-5 rounded-2xl border ${s.status === 'pending' ? 'border-amber-500/50' : s.status === 'suspended' ? 'border-rose-500/50' : 'border-slate-800'} space-y-3 text-xs">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="flex items-center space-x-3.5">
            ${s.shopPhoto ? `<img src="${partsEsc(s.shopPhoto)}" class="w-16 h-14 rounded-xl object-cover border border-slate-700 shrink-0">` : ''}
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h4 class="text-base font-extrabold text-white">${partsEsc(s.businessName)}</h4>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${s.status === 'approved' ? 'bg-emerald-500/20 text-emerald-300' : s.status === 'pending' ? 'bg-amber-500/20 text-amber-300' : 'bg-rose-500/20 text-rose-300'}">${partsEsc(s.status)}</span>
              </div>
              <p class="text-slate-400">Owner: <strong class="text-slate-200">${partsEsc(s.ownerName)}</strong> &bull; ${partsEsc(s.businessType)} &bull; ${partsEsc(s.city)}, ${partsEsc(s.country)}</p>
              <p class="text-slate-400">CNIC / Business Reg: <span class="font-mono text-amber-300">${partsEsc(s.cnicOrRegNumber)}</span> &bull; Mobile OTP: <strong class="text-emerald-400">${s.otpVerified ? 'VERIFIED' : 'Unverified'}</strong> ${s.authorizationRef ? `&bull; Auth Ref: <span class="text-sky-300">${partsEsc(s.authorizationRef)}</span>` : ''}</p>
              <p class="text-slate-500">${partsEsc(s.shopAddress)} &bull; ${partsEsc(s.email)} &bull; ${partsEsc(s.phone)}</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-2 shrink-0">
            ${(s.status === 'pending' || s.status === 'docs_requested') ? `
              <button type="button" onclick="adminReviewPartSeller('${partsEsc(s.id)}', 'approved')" class="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold">Approve &amp; Grant Official Badge</button>
              <button type="button" onclick="adminReviewPartSeller('${partsEsc(s.id)}', 'docs_requested')" class="px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500 text-sky-300 hover:text-slate-950 border border-sky-500/40 font-bold">Request Additional Docs</button>
              <button type="button" onclick="adminReviewPartSeller('${partsEsc(s.id)}', 'rejected')" class="px-3.5 py-2 rounded-xl bg-rose-600/25 hover:bg-rose-600 text-rose-200 border border-rose-500/40 font-bold">Reject</button>
            ` : s.status === 'approved' ? `
              <button type="button" onclick="adminReviewPartSeller('${partsEsc(s.id)}', 'suspended')" class="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold">Suspend &amp; Revoke Approval</button>
            ` : `
              <button type="button" onclick="adminReviewPartSeller('${partsEsc(s.id)}', 'approved')" class="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 font-bold">Restore Official Approval</button>
            `}
          </div>
        </div>
        ${(s.verificationDocPhoto || s.authorizationDocPhoto) ? `
          <div class="flex flex-wrap gap-3 pt-2 border-t border-slate-800/80">
            ${s.verificationDocPhoto ? `<div><span class="text-[10px] text-slate-500 block mb-1">CNIC / Reg Document:</span><img src="${partsEsc(s.verificationDocPhoto)}" class="w-28 h-16 rounded-lg object-cover border border-slate-700"></div>` : ''}
            ${s.authorizationDocPhoto ? `<div><span class="text-[10px] text-slate-500 block mb-1">Manufacturer Auth Proof:</span><img src="${partsEsc(s.authorizationDocPhoto)}" class="w-28 h-16 rounded-lg object-cover border border-slate-700"></div>` : ''}
          </div>
        ` : ''}
      </div>
    `).join('');
  } else if (sub === 'listings') {
    panel.innerHTML = (appState.parts || []).map(p => `
      <div class="glass-panel p-4 rounded-2xl border ${p.moderationStatus === 'flagged' ? 'border-rose-500/50 bg-rose-950/15' : 'border-slate-800'} flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div class="flex items-center space-x-3">
          <img src="${partsEsc(p.image)}" class="w-16 h-12 rounded-xl object-cover border border-slate-700 shrink-0">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <strong class="text-white text-sm">${partsEsc(p.name)}</strong>
              <span class="px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${p.moderationStatus === 'flagged' ? 'bg-rose-600 text-white' : p.moderationStatus === 'rejected' ? 'bg-slate-700 text-slate-300' : 'bg-emerald-500/20 text-emerald-300'}">${partsEsc(p.moderationStatus || 'approved')}</span>
              ${p.featured ? '<span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[9px] font-bold">Featured</span>' : ''}
            </div>
            <p class="text-slate-400">${formatCurrency(p.price)} &bull; Seller: ${partsEsc(p.sellerName)} &bull; Stock: ${getPartStock(p)}</p>
            ${(p.moderationReasons && p.moderationReasons.length) ? `<p class="text-rose-300 mt-0.5">Fraud Signals: ${partsEsc(p.moderationReasons.join('; '))}</p>` : ''}
          </div>
        </div>
        <div class="flex flex-wrap gap-2 shrink-0">
          ${p.moderationStatus !== 'approved' ? `<button type="button" onclick="adminModeratePartListing('${partsEsc(p.id)}', 'approved')" class="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-extrabold">Approve</button>` : `<button type="button" onclick="adminModeratePartListing('${partsEsc(p.id)}', 'flagged')" class="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">Flag</button>`}
          <button type="button" onclick="adminTogglePartFeatured('${partsEsc(p.id)}')" class="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-bold">${p.featured ? 'Unfeature' : 'Feature'}</button>
          <button type="button" onclick="adminDeletePartListing('${partsEsc(p.id)}')" class="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold">Delete</button>
        </div>
      </div>
    `).join('');
  } else if (sub === 'orders') {
    panel.innerHTML = orders.length ? orders.map(o => {
      const hasTx = Boolean(o.providerTransactionId && o.paymentProvider && o.paymentProvider !== 'cod' && o.paymentProvider !== 'direct_request');
      return `
      <div class="glass-panel p-4 rounded-2xl border border-slate-800 space-y-2 text-xs">
        <div class="flex flex-wrap justify-between gap-2">
          <strong class="font-mono text-amber-400">${partsEsc(o.trackingCode || o.id)}</strong>
          <span class="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 font-bold">${partsEsc(o.orderStatus || o.status)} &bull; ${partsEsc(o.escrowStatus)}</span>
        </div>
        <p class="text-white font-bold">${partsEsc(o.partName)} — $${Number(o.quoteBreakdown?.totalUsd || o.subtotal || o.price || 0).toFixed(2)} ${o.kycAmlVerified ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[9px] uppercase">KYC Verified</span>' : ''}</p>
        <p class="text-slate-400">Customer: ${partsEsc(o.customerName)} (${partsEsc(o.country || 'PK')}) &bull; Seller: ${partsEsc(o.sellerName)} &bull; Provider: <span class="font-mono">${partsEsc(o.paymentProvider || 'cod')}</span> ${o.providerTransactionId ? `(${partsEsc(o.providerTransactionId)})` : '(No Gateway Tx)'}</p>
        ${o.refundReason ? `<p class="text-rose-300">Dispute/Refund Reason: ${partsEsc(o.refundReason)}</p>` : ''}
        <div class="flex flex-wrap gap-2 pt-1">
          <button type="button" onclick="openOrderReceiptModal('${partsEsc(o.id)}')" class="px-3 py-1.5 rounded-lg bg-slate-800 text-sky-300 font-bold">Receipt</button>
          ${hasTx ? `<button type="button" onclick="adminManagePartOrder('${partsEsc(o.id)}', 'release-escrow')" class="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-extrabold">Release Verified Provider Escrow</button>` : `<button type="button" onclick="adminManagePartOrder('${partsEsc(o.id)}', 'complete-cod')" class="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">Mark COD / Direct Completed</button>`}
          <button type="button" onclick="adminManagePartOrder('${partsEsc(o.id)}', 'approve-refund')" class="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-extrabold">${hasTx ? 'Execute Provider Refund' : 'Cancel &amp; Restock Order'}</button>
          <button type="button" onclick="adminManagePartOrder('${partsEsc(o.id)}', 'mark-dispatched')" class="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold">Mark Dispatched</button>
          <button type="button" onclick="adminManagePartOrder('${partsEsc(o.id)}', 'delete-test-order')" class="px-3 py-1.5 rounded-lg bg-rose-600/25 text-rose-200 border border-rose-500/40 font-bold">Remove</button>
        </div>
      </div>
    `; }).join('') : '<div class="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">No spare parts orders placed yet.</div>';
  } else if (sub === 'countries') {
    const caps = partsMarketState.globalCaps || appState.globalServerCapabilities || {};
    const allCountries = typeof GLOBAL_193_COUNTRIES !== 'undefined' ? GLOBAL_193_COUNTRIES : [];
    const q = (partsMarketState.adminCountrySearch || '').toLowerCase().trim();
    const reg = partsMarketState.adminCountryRegion || 'ALL';
    const filteredC = allCountries.filter(c => {
      if (reg !== 'ALL' && c.region !== reg) return false;
      if (q && !`${c.name} ${c.iso2} ${c.currency} ${c.region}`.toLowerCase().includes(q)) return false;
      return true;
    });
    panel.innerHTML = `
      <div class="glass-panel p-4 rounded-2xl border border-slate-800 space-y-3 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 class="text-sm font-black text-white">Live Licensed Payment &amp; Escrow Provider Status (Vercel Environment)</h4>
            <p class="text-[11px] text-slate-400">Country escrow badges stay disabled until merchant API keys, webhook secrets, and local compliance are active.</p>
          </div>
          <button type="button" onclick="initGlobalEscrowCoverage('')" class="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-extrabold">Refresh Server Status</button>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          ${['stripe', 'escrow_com', 'paypal'].map(pk => {
            const pInfo = caps[pk] || { configured: false, label: pk };
            return `
              <div class="p-3 rounded-xl bg-slate-950 border ${pInfo.configured ? 'border-emerald-500/40' : 'border-amber-500/30'}">
                <div class="flex items-center justify-between">
                  <strong class="text-white uppercase">${partsEsc(pk.replace('_', '.'))}</strong>
                  <span class="px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${pInfo.configured ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}">${pInfo.configured ? 'LIVE CONFIGURED' : 'NOT CONFIGURED'}</span>
                </div>
                <p class="text-[11px] text-slate-400 mt-1">${partsEsc(pInfo.label || '')}</p>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="glass-panel p-4 rounded-2xl border border-slate-800 space-y-3 text-xs">
        <div class="flex flex-wrap gap-2 items-center justify-between">
          <div class="font-bold text-white">193 UN Member Countries Compliance Directory (${filteredC.length} shown of ${allCountries.length})</div>
          <div class="flex flex-wrap gap-2">
            <input type="text" id="admin-country-search-input" value="${partsEsc(partsMarketState.adminCountrySearch || '')}" oninput="partsMarketState.adminCountrySearch=this.value; renderAdminPartsHub();" placeholder="Search country, ISO2, currency..." class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white">
            <select onchange="partsMarketState.adminCountryRegion=this.value; renderAdminPartsHub();" class="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white">
              ${['ALL', 'Asia', 'Middle East', 'Europe', 'Americas', 'Africa', 'Oceania'].map(r => `<option value="${r}" ${reg === r ? 'selected' : ''}>${r === 'ALL' ? 'All Regions' : r}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="max-h-96 overflow-y-auto space-y-2 pr-1">
          ${filteredC.slice(0, 60).map(c => {
            const eff = getEffectiveClientCountryProfile(c.iso2);
            return `
              <div class="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <strong class="text-white">${partsEsc(eff.name)} (${partsEsc(eff.iso2)})</strong>
                    <span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-800 text-slate-300">${partsEsc(eff.currency)} @ ${eff.fxRateUsd} &bull; VAT ${eff.vatPct}%</span>
                    <span class="px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${eff.sanctionedBlocked ? 'bg-rose-500/20 text-rose-300' : eff.onlineEscrowActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}">${eff.sanctionedBlocked ? 'Sanctioned Block' : eff.onlineEscrowActive ? 'Escrow Active' : 'Pending Gateway Activation'}</span>
                  </div>
                  <p class="text-[11px] text-slate-400 mt-0.5">Carriers: ${partsEsc((eff.shippingOptions || []).join(', '))} &bull; ${partsEsc(eff.complianceNote)}</p>
                </div>
                <div class="flex gap-2 shrink-0">
                  <button type="button" onclick="adminEditCountryConfig('${partsEsc(eff.iso2)}')" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-white font-bold">Configure Country</button>
                </div>
              </div>
            `;
          }).join('')}
          ${filteredC.length > 60 ? `<p class="text-[11px] text-slate-400 text-center py-2">Showing first 60 matching countries. Use search or region filter to inspect any of the 193 countries.</p>` : ''}
        </div>
      </div>
    `;
  } else if (sub === 'analytics') {
    const byCountry = {};
    orders.forEach(o => {
      const k = o.country || o.countryIso || 'Unknown';
      if (!byCountry[k]) byCountry[k] = { orders: 0, usd: 0, verifiedEscrow: 0, codOrDirect: 0 };
      byCountry[k].orders += 1;
      byCountry[k].usd += Number(o.quoteBreakdown?.totalUsd || o.subtotal || o.price || 0);
      if (o.providerTransactionId) byCountry[k].verifiedEscrow += 1;
      else byCountry[k].codOrDirect += 1;
    });
    const logs = appState.globalAuditLogs || [];
    panel.innerHTML = `
      <div class="glass-panel p-4 rounded-2xl border border-slate-800 space-y-3 text-xs">
        <h4 class="text-sm font-black text-white">Country-Wise International Sales &amp; Settlement Report</h4>
        ${Object.keys(byCountry).length ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            ${Object.entries(byCountry).map(([cName, st]) => `
              <div class="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <strong class="text-white">${partsEsc(cName)}</strong>
                <div class="text-amber-400 font-black font-mono text-base">$${st.usd.toFixed(2)}</div>
                <div class="text-slate-400">${st.orders} orders &bull; Verified Gateway: ${st.verifiedEscrow} &bull; COD/Direct: ${st.codOrDirect}</div>
              </div>
            `).join('')}
          </div>
        ` : '<p class="text-slate-400">No country transaction data recorded yet.</p>'}
      </div>

      <div class="glass-panel p-4 rounded-2xl border border-slate-800 space-y-2 text-xs">
        <h4 class="text-sm font-black text-white">Immutable Payment &amp; Compliance Audit Log (${logs.length})</h4>
        <div class="max-h-72 overflow-y-auto space-y-1.5">
          ${logs.length ? logs.slice(0, 40).map(l => `
            <div class="p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-300">
              <span class="text-amber-400">${partsEsc(l.timestamp || '')}</span> &bull; <strong>${partsEsc(l.eventType)}</strong> &bull; ${partsEsc(l.trackingCode || l.iso2 || '')} &bull; ${partsEsc(l.actor || '')}
            </div>
          `).join('') : '<p class="text-slate-400">Audit events appear here automatically for checkout sessions, webhook signatures, compliance blocks, and Admin edits.</p>'}
        </div>
      </div>
    `;
  } else if (sub === 'reports') {
    panel.innerHTML = (appState.partReports || []).length ? appState.partReports.map(r => `
      <div class="glass-panel p-4 rounded-2xl border ${r.status === 'Resolved' ? 'border-slate-800 opacity-75' : 'border-rose-500/50'} space-y-2 text-xs">
        <div class="flex flex-wrap justify-between items-center gap-2">
          <strong class="text-white">${partsEsc(r.targetName)}</strong>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${r.status === 'Resolved' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}">${partsEsc(r.status)}</span>
        </div>
        <p class="text-rose-300 font-semibold">Reason: ${partsEsc(r.reason)}</p>
        <p class="text-slate-300">${partsEsc(r.details)}</p>
        <p class="text-slate-500">Reported by ${partsEsc(r.reporterName)} (${partsEsc(r.reporterEmail)})</p>
        <div class="flex flex-wrap gap-2 pt-1">
          ${r.sellerId ? `<button type="button" onclick="adminReviewPartSeller('${partsEsc(r.sellerId)}', 'suspended')" class="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold">Suspend Reported Seller</button>` : ''}
          <button type="button" onclick="adminResolvePartReport('${partsEsc(r.id)}')" class="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-extrabold">Mark Resolved</button>
        </div>
      </div>
    `).join('') : '<div class="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">No suspicious seller or product complaints reported.</div>';
  }
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function adminReviewPartSeller(sellerId, decision) {
  if (typeof requireOwnerAccess === 'function' && !requireOwnerAccess()) return;
  const seller = getPartSellerById(sellerId);
  if (!seller) return;

  if (decision === 'rejected' || decision === 'suspended' || decision === 'docs_requested') {
    const defaultMsg = decision === 'docs_requested'
      ? 'Please upload clearer CNIC / Shop Registration / Manufacturer Authorization PDF or photo.'
      : (decision === 'rejected' ? 'Incomplete CNIC or authorization documents.' : 'Suspended pending compliance/fraud investigation.');
    const reason = prompt(`Enter reason/note for setting "${seller.businessName}" to ${decision}:`, defaultMsg);
    if (reason === null) return;
    seller.rejectionReason = reason.trim();
  }

  seller.status = decision;
  seller.officialBadge = decision === 'approved';
  seller.reviewedAt = new Date().toISOString();

  // Propagate verifiedSeller status to all seller's parts in catalog
  (appState.parts || []).forEach(p => {
    if (p.sellerId === seller.id) {
      p.verifiedSeller = seller.officialBadge;
      if (decision === 'suspended') p.moderationStatus = 'flagged';
      else if (decision === 'approved' && p.moderationStatus === 'flagged') p.moderationStatus = 'approved';
      if (typeof sbSaveSparePart === 'function') sbSaveSparePart(p);
    }
  });

  if (typeof sbSavePartsMarketplaceRecord === 'function') {
    await sbSavePartsMarketplaceRecord('seller', seller);
  }
  persistPartsMarketplaceLocalState();
  renderSpareParts();
  renderPartsSellerPortal();
  renderAdminPartsHub();
  showToast('Seller Status Updated', `${seller.businessName} is now ${decision.toUpperCase()}.`, decision === 'approved' ? 'success' : 'info');
}

async function adminModeratePartListing(partId, nextModStatus) {
  if (typeof requireOwnerAccess === 'function' && !requireOwnerAccess()) return;
  const part = (appState.parts || []).find(p => p.id === partId);
  if (!part) return;
  part.moderationStatus = nextModStatus;
  if (nextModStatus === 'approved') part.moderationReasons = [];
  if (typeof sbSaveSparePart === 'function') await sbSaveSparePart(part);
  persistPartsMarketplaceLocalState();
  renderSpareParts();
  renderAdminPartsHub();
  showToast('Listing Moderated', `${part.name} set to ${nextModStatus}.`, 'success');
}

async function adminTogglePartFeatured(partId) {
  if (typeof requireOwnerAccess === 'function' && !requireOwnerAccess()) return;
  const part = (appState.parts || []).find(p => p.id === partId);
  if (!part) return;
  part.featured = !part.featured;
  if (typeof sbSaveSparePart === 'function') await sbSaveSparePart(part);
  persistPartsMarketplaceLocalState();
  renderSpareParts();
  renderAdminPartsHub();
}

async function adminDeletePartListing(partId) {
  if (typeof requireOwnerAccess === 'function' && !requireOwnerAccess()) return;
  if (!confirm('Delete this spare part listing permanently?')) return;
  appState.parts = (appState.parts || []).filter(p => p.id !== partId);
  if (typeof sbDeleteSparePart === 'function') await sbDeleteSparePart(partId);
  persistPartsMarketplaceLocalState();
  renderSpareParts();
  renderAdminPartsHub();
  showToast('Deleted', 'Spare part listing removed.', 'info');
}

async function adminEditCountryConfig(iso2) {
  if (typeof requireOwnerAccess === 'function' && !requireOwnerAccess()) return;
  const eff = getEffectiveClientCountryProfile(iso2);
  const nextVat = prompt(`Edit Tax/VAT % for ${eff.name} (${eff.iso2}):`, String(eff.vatPct || 0));
  if (nextVat === null) return;
  const enableCod = confirm(`Allow Cash on Delivery (COD) for ${eff.name}? Click OK = Yes, Cancel = No`);
  const adminEmail = (typeof OWNER_EMAIL !== 'undefined' ? OWNER_EMAIL : 'desihoodcars@gmail.com');
  const adminPin = (typeof getOwnerPin === 'function' ? getOwnerPin() : 'AHMAD2026');

  const res = await fetch('/api/global-escrow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'save-country-config',
      adminEmail,
      adminPin,
      iso2: eff.iso2,
      vatPct: Number(nextVat) || 0,
      fxRateUsd: eff.fxRateUsd,
      codSupported: enableCod,
      enabled: !eff.sanctionedBlocked
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    showToast('Config Save Error', data.message || 'Could not update country config.', 'error');
    return;
  }
  appState.globalCountryOverrides = data.overrides || appState.globalCountryOverrides || {};
  renderGlobalPartsMarketplaceBar();
  renderAdminPartsHub();
  showToast('Country Config Saved', `${eff.name} compliance, VAT (${nextVat}%), and COD rules updated in Supabase.`, 'success');
}

async function adminManagePartOrder(orderId, cmd) {
  if (typeof requireOwnerAccess === 'function' && !requireOwnerAccess()) return;
  const order = (appState.partOrders || []).find(o => o.id === orderId);
  if (!order) return;

  const hasTx = Boolean(order.providerTransactionId && order.paymentProvider && order.paymentProvider !== 'cod' && order.paymentProvider !== 'direct_request');

  if (cmd === 'delete-test-order') {
    appState.partOrders = (appState.partOrders || []).filter(o => o.id !== orderId);
    if (typeof sbDeletePartsMarketplaceRecord === 'function') await sbDeletePartsMarketplaceRecord(orderId);
    persistPartsMarketplaceLocalState();
    renderAdminPartsHub();
    showToast('Order Removed', `${order.trackingCode || order.id} deleted.`, 'info');
    return;
  }

  if (cmd === 'release-escrow') {
    if (!hasTx) {
      showToast('No Provider TX', 'Cannot simulate escrow release on COD or Direct orders without a verified external payment provider TX.', 'error');
      return;
    }
    const apiRes = await fetch('/api/global-escrow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'release-escrow', order })
    }).then(r => r.json().catch(() => ({}))).catch(() => ({}));
    if (!apiRes?.ok) {
      showToast('Provider Error', apiRes?.message || 'Escrow provider disbursement failed.', 'error');
      return;
    }
    order.escrowStatus = 'Released via Licensed Provider';
    order.orderStatus = 'Completed (Provider Escrow Disbursed)';
    order.status = order.orderStatus;
    const seller = getPartSellerById(order.sellerId);
    if (seller) {
      seller.completedOrders = Number(seller.completedOrders || 0) + 1;
      if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('seller', seller);
    }
  } else if (cmd === 'complete-cod') {
    order.escrowStatus = order.paymentProvider === 'cod' ? 'COD Handover Confirmed (No Online Escrow)' : 'Direct Order Settled (No Online Escrow)';
    order.orderStatus = 'Completed (COD / Direct)';
    order.status = order.orderStatus;
  } else if (cmd === 'approve-refund') {
    if (hasTx) {
      const apiRes = await fetch('/api/global-escrow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'refund-order', order })
      }).then(r => r.json().catch(() => ({}))).catch(() => ({}));
      if (!apiRes?.ok) {
        showToast('Provider Refund Failed', apiRes?.message || 'Provider refund API returned error.', 'error');
        return;
      }
      order.escrowStatus = 'Refunded via Provider';
    } else {
      order.escrowStatus = 'Cancelled / Direct Order Closed (Restocked)';
    }
    order.orderStatus = 'Refund Approved & Completed';
    order.status = order.orderStatus;
    const items = Array.isArray(order.items) && order.items.length ? order.items : [{ partId: order.partId, qty: 1 }];
    for (const it of items) {
      const part = (appState.parts || []).find(p => p.id === it.partId);
      if (part) {
        part.inStock = getPartStock(part) + Number(it.qty || 1);
        part.stock = part.inStock;
        if (typeof sbSaveSparePart === 'function') await sbSaveSparePart(part);
      }
    }
  } else if (cmd === 'mark-dispatched') {
    order.orderStatus = 'Dispatched via Tracked Courier';
    order.status = order.orderStatus;
  }

  order.auditTrail = [...(order.auditTrail || []), { ts: new Date().toISOString(), event: `ADMIN_${cmd.toUpperCase()}`, actor: 'Owner Admin' }];
  order.updatedAt = new Date().toISOString();
  if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('order', order);
  persistPartsMarketplaceLocalState();
  renderSpareParts();
  renderPartsSellerPortal();
  renderAdminPartsHub();
  showToast('Order Updated', `${order.trackingCode} updated cleanly.`, 'success');
}

async function adminResolvePartReport(reportId) {
  if (typeof requireOwnerAccess === 'function' && !requireOwnerAccess()) return;
  const report = (appState.partReports || []).find(r => r.id === reportId);
  if (!report) return;
  report.status = 'Resolved';
  if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('report', report);
  persistPartsMarketplaceLocalState();
  renderAdminPartsHub();
  showToast('Report Resolved', 'Customer complaint marked Resolved.', 'success');
}
