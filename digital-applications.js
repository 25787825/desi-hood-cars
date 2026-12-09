/**
 * Desi Hood Cars — Two-Marketplace Navigation, Digital Buyer & Seller Applications
 * (CNIC + Ownership Docs + Mobile OTP + Application Tracking + Privacy Guard + Spare Parts Comparison)
 */

const DIGITAL_APPS_STATE_KEY = 'dhc_digital_applications_v1';

let digitalAppsState = {
  docs: {
    vehCnicFront: '',
    vehCnicBack: '',
    vehRegBook: '',
    vehOwnershipCert: '',
    vehTransferDoc: '',
    vehSupportingDocs: [],
    psCnicFront: '',
    psCnicBack: '',
    psOwnershipCert: ''
  },
  vehOtp: { phone: '', challengeToken: '', verifiedPhone: '', verifiedProof: '' },
  buyerOtp: { phone: '', challengeToken: '', verifiedPhone: '', verifiedProof: '' },
  vehicleCategoryPreset: 'all', // 'all' | 'cars' | 'new-cars' | 'used-cars' | 'suvs' | 'new-suvs' | 'used-suvs' | 'featured' | 'dealer' | 'private'
  comparePartIds: []
};

function dEsc(str = '') {
  if (typeof escapeHtml === 'function') return escapeHtml(str);
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ==========================================
// 1. TWO-MARKETPLACE TOP NAVIGATION MENUS
// ==========================================
function togglePrimaryNavDropdown(menuId, evt) {
  if (evt) evt.stopPropagation();
  const target = document.getElementById(menuId);
  if (!target) return;
  const isOpen = !target.classList.contains('hidden');
  closeAllPrimaryNavDropdowns();
  if (!isOpen) {
    target.classList.remove('hidden');
  }
}

function closeAllPrimaryNavDropdowns() {
  ['nav-dropdown-cars-suvs', 'nav-dropdown-spare-parts'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
}

document.addEventListener('click', (e) => {
  const nav = document.getElementById('primary-two-marketplace-nav');
  if (nav && !nav.contains(e.target)) {
    closeAllPrimaryNavDropdowns();
  }
});

// ==========================================
// 2. CARS & SUVs MARKETPLACE CATEGORY PRESETS
// ==========================================
function openVehicleCategory(preset = 'all', scrollToGrid = true) {
  closeAllPrimaryNavDropdowns();
  digitalAppsState.vehicleCategoryPreset = preset || 'all';
  if (typeof appState !== 'undefined') {
    appState.vehicleCategoryPreset = digitalAppsState.vehicleCategoryPreset;
  }

  if (typeof switchView === 'function' && appState?.currentView !== 'marketplace') {
    switchView('marketplace');
  }

  // Highlight active ribbon pill
  document.querySelectorAll('.veh-cat-pill').forEach(btn => {
    const active = btn.dataset.vehCat === digitalAppsState.vehicleCategoryPreset;
    btn.className = active
      ? 'veh-cat-pill px-3.5 py-2 rounded-xl text-xs font-extrabold bg-red-600 text-white shadow-md shadow-red-600/25 transition-colors'
      : 'veh-cat-pill px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900/90 text-slate-300 border border-slate-800 hover:border-red-500/40 hover:text-white transition-colors';
  });

  // Sync sidebar body style & new/used controls cleanly
  const bodySel = document.getElementById('filter-body-type');
  const quickBody = document.getElementById('quick-body-style');
  const quickCond = document.getElementById('quick-condition');
  const setRadio = (name, val) => {
    const r = document.querySelector(`input[name="${name}"][value="${val}"]`);
    if (r) r.checked = true;
  };

  if (preset === 'all') {
    if (bodySel) bodySel.value = '';
    if (quickBody) quickBody.value = '';
    if (quickCond) quickCond.value = 'all';
    setRadio('vehicleType', 'all');
  } else if (preset === 'all-cars') {
    if (bodySel) bodySel.value = '';
    if (quickBody) quickBody.value = '';
    if (quickCond) quickCond.value = 'all';
    setRadio('vehicleType', 'all');
  } else if (preset === 'new-cars') {
    if (bodySel) bodySel.value = '';
    if (quickBody) quickBody.value = '';
    if (quickCond) quickCond.value = 'new';
    setRadio('vehicleType', 'new');
  } else if (preset === 'used-cars') {
    if (bodySel) bodySel.value = '';
    if (quickBody) quickBody.value = '';
    if (quickCond) quickCond.value = 'used';
    setRadio('vehicleType', 'used');
  } else if (preset === 'all-suvs') {
    if (bodySel) bodySel.value = 'SUV';
    if (quickBody) quickBody.value = 'SUV';
    if (quickCond) quickCond.value = 'all';
    setRadio('vehicleType', 'all');
  } else if (preset === 'new-suvs') {
    if (bodySel) bodySel.value = 'SUV';
    if (quickBody) quickBody.value = 'SUV';
    if (quickCond) quickCond.value = 'new';
    setRadio('vehicleType', 'new');
  } else if (preset === 'used-suvs') {
    if (bodySel) bodySel.value = 'SUV';
    if (quickBody) quickBody.value = 'SUV';
    if (quickCond) quickCond.value = 'used';
    setRadio('vehicleType', 'used');
  }

  if (typeof syncPillStyles === 'function') syncPillStyles();
  if (typeof filterCars === 'function') filterCars();

  if (scrollToGrid) {
    const target = document.getElementById('inventory-showcase-section');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function openSellVehicleMode(bodyStyle = 'Car') {
  closeAllPrimaryNavDropdowns();
  if (typeof switchView === 'function') switchView('sell-car');
  const titleBadge = document.getElementById('sell-vehicle-type-badge');
  if (titleBadge) {
    titleBadge.textContent = bodyStyle === 'SUV'
      ? 'Sell Your SUV & 4x4 &bull; Top Dollar Certified Offer'
      : 'Top Dollar Certified Offers &bull; Sell Your Car Fast';
  }
}

function openVehiclesCompareView() {
  closeAllPrimaryNavDropdowns();
  if (typeof switchView === 'function') switchView('browse-more');
  if (typeof switchBrowseMoreTab === 'function') {
    const compareBtn = document.getElementById('bm-tab-compare');
    switchBrowseMoreTab('compare', compareBtn);
  }
}

// ==========================================
// 3. SPARE PARTS MARKETPLACE PRESETS & COMPARE
// ==========================================
function openSparePartsPreset(preset = 'all') {
  closeAllPrimaryNavDropdowns();

  if (preset === 'sell-car-parts' || preset === 'sell-suv-parts') {
    if (typeof openPartsSellerPortalEntry === 'function') {
      openPartsSellerPortalEntry();
      setTimeout(() => {
        const segEl = document.getElementById('part-form-vehicle-type');
        if (segEl) segEl.value = preset === 'sell-suv-parts' ? 'SUV / 4x4' : 'Car';
      }, 100);
    }
    return;
  }

  if (typeof switchView === 'function' && appState?.currentView !== 'spare-parts') {
    switchView('spare-parts');
  }

  const segEl = document.getElementById('parts-filter-vehicle');
  const condEl = document.getElementById('parts-filter-condition');

  if (preset === 'sellers') {
    if (typeof setPartsShowcaseMode === 'function') setPartsShowcaseMode('sellers');
    return;
  }

  if (typeof setPartsShowcaseMode === 'function') {
    partsMarketState.showcaseMode = 'all';
  }

  if (preset === 'all') {
    if (segEl) segEl.value = 'all';
    if (condEl) condEl.value = 'all';
    if (typeof filterPartsByCategory === 'function') filterPartsByCategory('all');
  } else if (preset === 'car-parts') {
    if (segEl) segEl.value = 'Car';
    if (condEl) condEl.value = 'all';
    if (typeof filterPartsByCategory === 'function') filterPartsByCategory('all');
  } else if (preset === 'suv-parts') {
    if (segEl) segEl.value = 'SUV / 4x4';
    if (condEl) condEl.value = 'all';
    if (typeof filterPartsByCategory === 'function') filterPartsByCategory('all');
  } else if (preset === 'new-parts') {
    if (segEl) segEl.value = 'all';
    if (condEl) condEl.value = 'Brand New';
    if (typeof filterPartsByCategory === 'function') filterPartsByCategory('all');
  } else if (preset === 'used-parts') {
    if (segEl) segEl.value = 'all';
    if (condEl) condEl.value = 'Used Tested';
    if (typeof filterPartsByCategory === 'function') filterPartsByCategory('all');
  } else if (preset === 'genuine-parts') {
    if (segEl) segEl.value = 'all';
    if (condEl) condEl.value = 'Genuine OEM';
    if (typeof filterPartsByCategory === 'function') filterPartsByCategory('all');
  } else {
    if (typeof filterPartsByCategory === 'function') filterPartsByCategory(preset);
  }

  if (typeof renderSpareParts === 'function') renderSpareParts();
}

function toggleComparePart(partId) {
  const idx = digitalAppsState.comparePartIds.indexOf(partId);
  if (idx >= 0) {
    digitalAppsState.comparePartIds.splice(idx, 1);
  } else {
    if (digitalAppsState.comparePartIds.length >= 3) {
      if (typeof showToast === 'function') {
        showToast('Compare Limit (3)', 'You can compare up to 3 spare parts side by side.', 'info');
      }
      return;
    }
    digitalAppsState.comparePartIds.push(partId);
  }
  updateComparePartsFloatingBar();
  if (typeof renderSpareParts === 'function') renderSpareParts();
}

function updateComparePartsFloatingBar() {
  const bar = document.getElementById('parts-compare-bar');
  const cnt = document.getElementById('parts-compare-count');
  if (!bar) return;
  const n = digitalAppsState.comparePartIds.length;
  bar.classList.toggle('hidden', n === 0);
  if (cnt) cnt.textContent = n;
}

function openComparePartsModal() {
  const wrap = document.getElementById('compare-parts-modal-content');
  if (!wrap) return;
  const list = (digitalAppsState.comparePartIds || [])
    .map(id => (appState?.parts || []).find(p => p.id === id))
    .filter(Boolean);

  if (list.length < 2) {
    if (typeof showToast === 'function') {
      showToast('Select 2+ Parts', 'Click "Compare" on 2 or 3 spare parts cards to compare specs side by side.', 'info');
    }
    return;
  }

  wrap.innerHTML = `
    <div class="overflow-x-auto">
      <table class="w-full text-left border-collapse text-xs">
        <thead>
          <tr class="border-b border-slate-800">
            <th class="p-3 text-slate-400 font-bold uppercase w-36">Specification</th>
            ${list.map(p => `
              <th class="p-3 text-white font-bold min-w-[180px]">
                <img src="${dEsc(p.image)}" alt="" class="w-full h-24 object-cover rounded-xl mb-2 border border-slate-700">
                <div class="line-clamp-2">${dEsc(p.name)}</div>
              </th>
            `).join('')}
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-800/80">
          <tr><td class="p-3 text-slate-400 font-semibold">Price</td>${list.map(p => `<td class="p-3 font-black text-amber-400 font-mono">${typeof formatCurrency === 'function' ? formatCurrency(p.price) : '$' + p.price}</td>`).join('')}</tr>
          <tr><td class="p-3 text-slate-400 font-semibold">Brand / Make</td>${list.map(p => `<td class="p-3 text-white">${dEsc(p.brand || p.make || 'OEM / Certified')}</td>`).join('')}</tr>
          <tr><td class="p-3 text-slate-400 font-semibold">Condition</td>${list.map(p => `<td class="p-3 text-emerald-300 font-bold">${dEsc(p.condition)}</td>`).join('')}</tr>
          <tr><td class="p-3 text-slate-400 font-semibold">Vehicle Segment</td>${list.map(p => `<td class="p-3 text-sky-300">${dEsc(p.vehicleType || 'Car & SUV')}</td>`).join('')}</tr>
          <tr><td class="p-3 text-slate-400 font-semibold">Compatibility</td>${list.map(p => `<td class="p-3 text-slate-300">${dEsc(p.compatibility)}</td>`).join('')}</tr>
          <tr><td class="p-3 text-slate-400 font-semibold">Availability</td>${list.map(p => `<td class="p-3 text-slate-200">${Number(p.inStock ?? p.stock ?? 0)} in stock</td>`).join('')}</tr>
          <tr><td class="p-3 text-slate-400 font-semibold">Verified Seller</td>${list.map(p => `<td class="p-3 text-emerald-300">${dEsc(p.sellerName || 'Official Parts Dealer')}</td>`).join('')}</tr>
          <tr><td class="p-3 text-slate-400 font-semibold">Warranty</td>${list.map(p => `<td class="p-3 text-slate-300">${dEsc(p.warranty || '1 Year Guarantee')}</td>`).join('')}</tr>
          <tr>
            <td class="p-3"></td>
            ${list.map(p => `<td class="p-3"><button type="button" onclick="closeModal('modal-compare-parts'); openPartCheckoutModal('${dEsc(p.id)}')" class="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold">Buy Now</button></td>`).join('')}
          </tr>
        </tbody>
      </table>
    </div>
  `;
  if (typeof openModal === 'function') openModal('modal-compare-parts');
}

// ==========================================
// 4. DIGITAL DOCUMENTS UPLOAD (PDF, JPG, PNG)
// ==========================================
async function handleDigitalDocumentUpload(inputEl, targetKey, previewElId, isMultiple = false) {
  const files = Array.from(inputEl?.files || []);
  if (!files.length) return;
  const results = [];

  for (const file of files.slice(0, isMultiple ? 5 : 1)) {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (isPdf) {
      if (file.size > 400 * 1024) {
        if (typeof showToast === 'function') showToast('PDF Too Large', `"${file.name}" exceeds 400KB limit for cloud storage. Please compress or upload JPG/PNG.`, 'error');
        continue;
      }
      const dataUrl = await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      if (dataUrl) results.push({ name: file.name, type: 'pdf', data: dataUrl });
    } else {
      const compressed = typeof compressImageForFallback === 'function'
        ? await compressImageForFallback(file, 820, 0.72)
        : await new Promise(resolve => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
      if (compressed) results.push({ name: file.name, type: 'image', data: compressed });
    }
  }

  if (!results.length) return;

  if (isMultiple) {
    digitalAppsState.docs[targetKey] = [...(digitalAppsState.docs[targetKey] || []), ...results.map(r => r.data)].slice(0, 5);
  } else {
    digitalAppsState.docs[targetKey] = results[0].data;
  }

  const prevEl = document.getElementById(previewElId);
  if (prevEl) {
    prevEl.innerHTML = results.map(r => r.type === 'pdf'
      ? `<span class="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">PDF: ${dEsc(r.name)}</span>`
      : `<img src="${dEsc(r.data)}" alt="${dEsc(r.name)}" class="w-16 h-12 rounded-lg object-cover border border-emerald-500/40">`
    ).join('');
    prevEl.classList.remove('hidden');
  }
}

// ==========================================
// 5. MOBILE OTP FOR VEHICLE SELLERS & BUYERS
// ==========================================
async function sendDigitalMobileOtp(roleKey, phoneInputId, statusBoxId, verifyRowId, btnId) {
  const phone = (document.getElementById(phoneInputId)?.value || '').trim();
  const statusEl = document.getElementById(statusBoxId);
  const verifyRow = document.getElementById(verifyRowId);
  const btn = document.getElementById(btnId);
  if (phone.replace(/\D/g, '').length < 9) {
    if (typeof showToast === 'function') showToast('Invalid Phone', 'Enter a valid mobile number with country code first.', 'error');
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }

  try {
    const res = await fetch('/api/spare-parts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ action: 'send-otp', phone })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      if (statusEl) {
        statusEl.textContent = data?.message || 'Could not send OTP right now.';
        statusEl.classList.remove('hidden');
      }
      return;
    }
    digitalAppsState[roleKey] = {
      phone: data.phone || phone,
      challengeToken: data.challengeToken || '',
      verifiedPhone: '',
      verifiedProof: ''
    };
    if (verifyRow) verifyRow.classList.remove('hidden');
    if (statusEl) {
      statusEl.innerHTML = data.smsDelivered
        ? `SMS OTP sent to <strong>${dEsc(data.phone)}</strong>.`
        : `Verification Code (Sandbox SMS): <strong class="font-mono text-amber-300">${dEsc(data.previewOtpCode)}</strong> &mdash; enter below to verify.`;
      statusEl.classList.remove('hidden');
    }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Resend OTP'; }
  }
}

async function verifyDigitalMobileOtp(roleKey, phoneInputId, codeInputId, badgeId) {
  const st = digitalAppsState[roleKey] || {};
  const phone = st.phone || (document.getElementById(phoneInputId)?.value || '').trim();
  const code = (document.getElementById(codeInputId)?.value || '').trim();
  const badge = document.getElementById(badgeId);
  if (!st.challengeToken || code.length < 4) {
    if (typeof showToast === 'function') showToast('Enter OTP Code', 'Click Send OTP first and enter the 6-digit code.', 'error');
    return;
  }

  const res = await fetch('/api/spare-parts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ action: 'verify-otp', phone, code, challengeToken: st.challengeToken })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    if (typeof showToast === 'function') showToast('OTP Failed', data?.message || 'Invalid verification code.', 'error');
    return;
  }
  digitalAppsState[roleKey].verifiedPhone = data.phone || phone;
  digitalAppsState[roleKey].verifiedProof = data.verifiedProofToken || 'verified';
  if (badge) badge.classList.remove('hidden');
  if (typeof showToast === 'function') showToast('Mobile OTP Verified!', 'Your mobile number is now verified.', 'success');
}

// ==========================================
// 6. DIGITAL APPLICATION SUBMISSION & TRACKER
// ==========================================
async function submitDigitalApplicationToBackend(payload) {
  const res = await fetch('/api/applications', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ action: 'submit-application', ...payload })
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data?.ok && data.application) {
    if (typeof appState !== 'undefined') {
      appState.digitalApplications = [data.application, ...(appState.digitalApplications || []).filter(a => a.applicationId !== data.applicationId)];
      if (typeof saveAllState === 'function') saveAllState();
    }
  }
  return { status: res.status, ...data };
}

function openApplicationTrackerModal(prefill = '') {
  closeAllPrimaryNavDropdowns();
  const input = document.getElementById('app-tracker-search-input');
  if (input && prefill) input.value = prefill;
  if (typeof openModal === 'function') openModal('modal-app-status-tracker');
  searchDigitalApplicationStatus();
}

async function searchDigitalApplicationStatus() {
  const input = document.getElementById('app-tracker-search-input');
  const listEl = document.getElementById('app-tracker-results-list');
  if (!listEl) return;
  const q = (input?.value || '').trim();

  if (!q) {
    const localApps = (typeof appState !== 'undefined' && Array.isArray(appState.digitalApplications)) ? appState.digitalApplications : [];
    const localDealerReqs = (typeof appState !== 'undefined' && Array.isArray(appState.dealerRequests)) ? appState.dealerRequests : [];
    const combined = [
      ...localApps.map(a => ({
        applicationId: a.applicationId || a.id,
        kind: a.kind,
        displayName: a.businessName || a.fullName,
        status: a.status,
        reviewNote: a.reviewNote || a.requestedDocsNote || '',
        city: a.city,
        country: a.country,
        otpVerified: a.otpVerified,
        submittedAt: a.submittedAt
      })),
      ...localDealerReqs.slice(0, 5).map(r => ({
        applicationId: r.applicationId || r.id,
        kind: 'vehicle_seller',
        displayName: r.name,
        status: r.status,
        reviewNote: r.reviewNote || '',
        city: r.city,
        country: r.countryName || r.country,
        otpVerified: r.otpVerified,
        submittedAt: r.submittedAt
      }))
    ];
    renderApplicationTrackerCards(combined, listEl);
    return;
  }

  listEl.innerHTML = '<div class="p-4 text-center text-xs text-slate-400">Checking verification records...</div>';
  let results = [];
  try {
    const res = await fetch(`/api/applications?q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok && Array.isArray(data.applications)) {
      results = data.applications;
    }
  } catch {}

  if (!results.length && typeof appState !== 'undefined') {
    const ql = q.toLowerCase();
    const localMatches = [
      ...(appState.digitalApplications || []),
      ...(appState.dealerRequests || []),
      ...(appState.partSellers || []),
      ...(appState.buyers || [])
    ].filter(x => {
      const idMatch = String(x.applicationId || x.id || '').toLowerCase() === ql;
      const emMatch = String(x.email || '').toLowerCase() === ql;
      return idMatch || emMatch;
    }).map(x => ({
      applicationId: x.applicationId || x.id,
      kind: x.kind || (x.businessType ? 'parts_seller' : 'vehicle_seller'),
      displayName: x.businessName || x.name || x.fullName,
      status: x.status || (x.verifiedBuyer ? 'approved' : 'pending'),
      reviewNote: x.reviewNote || x.rejectionReason || x.requestedDocsNote || '',
      city: x.city,
      country: x.countryName || x.country,
      otpVerified: Boolean(x.otpVerified),
      submittedAt: x.submittedAt || x.createdAt
    }));
    results = localMatches;
  }

  renderApplicationTrackerCards(results, listEl);
}

function renderApplicationTrackerCards(apps, container) {
  if (!apps || !apps.length) {
    container.innerHTML = '<div class="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">Enter your Application ID (e.g. APP-VEH-..., APP-BUY-..., APP-PRT-...) or registered email above to inspect verification status.</div>';
    return;
  }
  container.innerHTML = apps.map(a => {
    const st = String(a.status || 'pending').toLowerCase();
    const badgeCls = st === 'approved'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : st === 'docs_requested'
        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
        : st === 'rejected' || st === 'suspended'
          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
          : 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    return `
      <div class="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
        <div class="flex flex-wrap justify-between items-center gap-2">
          <span class="font-mono font-black text-amber-400">${dEsc(a.applicationId)}</span>
          <span class="px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase ${badgeCls}">${dEsc(st === 'docs_requested' ? 'Additional Docs Requested' : st)}</span>
        </div>
        <div class="text-white font-bold">${dEsc(a.displayName)} &bull; <span class="text-slate-400 font-normal">${dEsc(a.kind)}</span></div>
        <div class="text-slate-400">${dEsc(a.city || '')}${a.country ? `, ${dEsc(a.country)}` : ''} &bull; Mobile OTP: <strong class="text-emerald-400">${a.otpVerified ? 'Verified' : 'Pending'}</strong></div>
        ${a.reviewNote ? `<div class="p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sky-200"><strong>Admin Verification Note:</strong> ${dEsc(a.reviewNote)}</div>` : ''}
        <p class="text-[10px] text-slate-500">Privacy Notice: CNIC numbers, residential addresses, bank details &amp; document scans are encrypted/masked and never shown publicly.</p>
      </div>
    `;
  }).join('');
}

// ==========================================
// 7. CHECK VEHICLE SELLER VERIFICATION GATE
// ==========================================
function isVehicleSellerVerifiedForPublishing(dealer) {
  if (!dealer) return false;
  if (typeof appState !== 'undefined' && appState.isOwnerAuthenticated) return true;
  return Boolean(dealer.verified !== false && !dealer.banned);
}
