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
  buyNowPartId: null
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
  if (seller && seller.status === 'approved' && seller.officialBadge) return true;
  return Boolean(typeof appState !== 'undefined' && appState.isOwnerAuthenticated);
}

// ==========================================
// SPARE PARTS STORE VIEW, FILTERS & SMART SEARCH
// ==========================================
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
    if (category !== 'all' && part.category !== category) return false;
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
                <span class="text-[10px] text-slate-500 block uppercase">Escrow Protected</span>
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
          <button type="button" onclick="openPartDetailModal('${partsEsc(part.id)}')" class="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] font-semibold border border-slate-800 transition-colors">
            Inspect Fitment, Seller Proof &amp; Reviews
          </button>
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

  const hiddenId = document.getElementById('checkout-part-id');
  const summaryEl = document.getElementById('checkout-part-summary');
  const totalEl = document.getElementById('checkout-total-price');
  if (hiddenId) hiddenId.value = partId || 'CART';
  if (summaryEl) summaryEl.textContent = summaryText;
  if (totalEl) totalEl.textContent = formatCurrency(total);

  openModal('modal-part-checkout');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function handlePartCheckoutSubmit(e) {
  e.preventDefault();
  initSparePartsMarketplaceState();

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

  if (!itemsToOrder.length) {
    showToast('Checkout Error', 'No valid parts selected for purchase.', 'error');
    return;
  }

  const customerName = document.getElementById('checkout-name').value.trim();
  const phone = document.getElementById('checkout-phone').value.trim();
  const email = document.getElementById('checkout-email').value.trim().toLowerCase();
  const country = document.getElementById('checkout-country').value.trim();
  const city = document.getElementById('checkout-city').value.trim();
  const address = document.getElementById('checkout-address').value.trim();
  const paymentMethod = document.getElementById('checkout-payment-method').value;

  const isCod = paymentMethod.toLowerCase().includes('cash on delivery');
  const escrowState = isCod ? 'COD Protection Hold' : 'Held in Escrow';
  const subtotal = itemsToOrder.reduce((sum, x) => sum + Number(x.part.price || 0) * x.qty, 0);
  const primarySellerId = itemsToOrder[0].part.sellerId || 'psel-pk-lahore';
  const primarySellerName = itemsToOrder[0].part.sellerName || 'Official Verified Seller';
  const trackingCode = 'DHC-TRK-' + Math.floor(100000 + Math.random() * 900000);

  const order = {
    id: 'pord-' + Date.now(),
    trackingCode,
    sellerId: primarySellerId,
    sellerName: primarySellerName,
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
    price: subtotal,
    subtotal,
    currency: appState.currentCurrency || 'USD',
    customerName,
    customerEmail: email,
    phone,
    customerPhone: phone,
    country,
    city,
    address,
    paymentMethod,
    escrowStatus: escrowState,
    orderStatus: 'Confirmed & Protected in Escrow',
    status: 'Confirmed & Protected in Escrow',
    buyerConfirmed: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  appState.partOrders.unshift(order);

  // Decrement stock cleanly and persist updated spare parts + order in Supabase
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
  if (partsMarketState.activeCheckoutMode === 'cart') {
    partsMarketState.cart = [];
    updateCartBadgeCount();
  }

  persistPartsMarketplaceLocalState();
  await Promise.all(ops);

  closeModal('modal-part-checkout');
  renderSpareParts();
  if (typeof renderAdminPartsHub === 'function' && appState.isOwnerAuthenticated) renderAdminPartsHub();

  showToast('Order Confirmed & Escrow Protected!', `Order ${trackingCode} placed! Payment status: ${escrowState}.`, 'success');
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
    const isCancelled = status.includes('Cancelled');
    const isRefunded = o.escrowStatus === 'Refunded to Buyer';
    const isReleased = o.escrowStatus === 'Released to Seller';
    const canCancel = !isCancelled && !isRefunded && !isReleased && !status.includes('Dispatched') && !status.includes('Delivered');
    const canConfirmEscrow = !isCancelled && !isRefunded && !isReleased && (status.includes('Dispatched') || status.includes('Delivered'));
    const canRequestRefund = !isCancelled && !isRefunded && o.escrowStatus !== 'Dispute Hold';

    const escrowBadgeCls = isReleased
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : isRefunded
        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
        : o.escrowStatus === 'Dispute Hold'
          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
          : 'bg-amber-500/20 text-amber-300 border-amber-500/40';

    return `
      <div class="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
          <div>
            <span class="font-mono font-black text-amber-400">${partsEsc(o.trackingCode || o.id)}</span>
            <span class="text-slate-500 ml-2">&bull; ${new Date(o.createdAt).toLocaleString()}</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase ${escrowBadgeCls}">
              Escrow: ${partsEsc(o.escrowStatus || 'Held in Escrow')}
            </span>
            <span class="px-2.5 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-bold">
              ${partsEsc(status)}
            </span>
          </div>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h5 class="text-sm font-extrabold text-white">${partsEsc(o.partName)}</h5>
            <p class="text-slate-400">Buyer: ${partsEsc(o.customerName)} (${partsEsc(o.city)}, ${partsEsc(o.country)}) &bull; Payment: ${partsEsc(o.paymentMethod)}</p>
            <p class="text-slate-400">Verified Seller: <strong class="text-sky-400">${partsEsc(o.sellerName || 'Verified Parts Partner')}</strong></p>
          </div>
          <div class="text-right font-mono font-black text-lg text-amber-400">
            ${formatCurrency(o.subtotal || o.price || 0)}
          </div>
        </div>

        ${o.refundReason ? `<div class="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/30 text-rose-200"><strong>Refund / Dispute Note:</strong> ${partsEsc(o.refundReason)}</div>` : ''}

        <div class="flex flex-wrap items-center gap-2 pt-2">
          ${canCancel ? `
            <button type="button" onclick="buyerCancelPartOrder('${partsEsc(o.id)}')" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white font-bold transition-colors">
              Cancel Order
            </button>
          ` : ''}
          ${canConfirmEscrow ? `
            <button type="button" onclick="buyerConfirmDeliveryReleaseEscrow('${partsEsc(o.id)}')" class="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold transition-colors">
              Confirm Delivery &amp; Release Escrow Payment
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
  order.buyerConfirmed = true;
  order.orderStatus = 'Delivered & Completed';
  order.status = 'Delivered & Completed';
  order.escrowStatus = 'Released to Seller';
  order.updatedAt = new Date().toISOString();

  const seller = getPartSellerById(order.sellerId);
  if (seller) {
    seller.completedOrders = Number(seller.completedOrders || 0) + 1;
    if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('seller', seller);
  }
  if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('order', order);
  persistPartsMarketplaceLocalState();
  renderPartOrdersModal();
  if (typeof renderPartsSellerPortal === 'function') renderPartsSellerPortal();
  if (typeof renderAdminPartsHub === 'function' && appState.isOwnerAuthenticated) renderAdminPartsHub();
  showToast('Escrow Released!', 'Thank you for confirming delivery. Escrow funds have been released to the Verified Seller.', 'success');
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
    returnPolicy: '7-Day Escrow Protected Return',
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
            ${s.status === 'pending' ? `
              <button type="button" onclick="adminReviewPartSeller('${partsEsc(s.id)}', 'approved')" class="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold">Approve &amp; Grant Official Badge</button>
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
    panel.innerHTML = orders.length ? orders.map(o => `
      <div class="glass-panel p-4 rounded-2xl border border-slate-800 space-y-2 text-xs">
        <div class="flex flex-wrap justify-between gap-2">
          <strong class="font-mono text-amber-400">${partsEsc(o.trackingCode || o.id)}</strong>
          <span class="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 font-bold">${partsEsc(o.orderStatus || o.status)} &bull; Escrow: ${partsEsc(o.escrowStatus)}</span>
        </div>
        <p class="text-white font-bold">${partsEsc(o.partName)} — ${formatCurrency(o.subtotal || o.price || 0)}</p>
        <p class="text-slate-400">Customer: ${partsEsc(o.customerName)} (${partsEsc(o.customerEmail)}) &bull; Seller: ${partsEsc(o.sellerName)}</p>
        ${o.refundReason ? `<p class="text-rose-300">Dispute/Refund Reason: ${partsEsc(o.refundReason)}</p>` : ''}
        <div class="flex flex-wrap gap-2 pt-1">
          <button type="button" onclick="adminManagePartOrder('${partsEsc(o.id)}', 'release-escrow')" class="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-extrabold">Release Escrow to Seller</button>
          <button type="button" onclick="adminManagePartOrder('${partsEsc(o.id)}', 'approve-refund')" class="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-extrabold">Approve Refund &amp; Restock</button>
          <button type="button" onclick="adminManagePartOrder('${partsEsc(o.id)}', 'mark-dispatched')" class="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold">Mark Dispatched</button>
        </div>
      </div>
    `).join('') : '<div class="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">No spare parts orders placed yet.</div>';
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

  if (decision === 'rejected' || decision === 'suspended') {
    const reason = prompt(`Enter reason for setting "${seller.businessName}" to ${decision}:`, decision === 'rejected' ? 'Incomplete CNIC or authorization documents.' : 'Suspended pending compliance/fraud investigation.');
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

async function adminManagePartOrder(orderId, cmd) {
  if (typeof requireOwnerAccess === 'function' && !requireOwnerAccess()) return;
  const order = (appState.partOrders || []).find(o => o.id === orderId);
  if (!order) return;

  if (cmd === 'release-escrow') {
    order.escrowStatus = 'Released to Seller';
    order.orderStatus = 'Completed (Escrow Released)';
    order.status = order.orderStatus;
    const seller = getPartSellerById(order.sellerId);
    if (seller) {
      seller.completedOrders = Number(seller.completedOrders || 0) + 1;
      if (typeof sbSavePartsMarketplaceRecord === 'function') await sbSavePartsMarketplaceRecord('seller', seller);
    }
  } else if (cmd === 'approve-refund') {
    order.escrowStatus = 'Refunded to Buyer';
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
