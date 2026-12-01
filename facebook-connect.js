/**
 * Desi Hood Cars — Facebook Page Auto-Post Client Engine
 * Target Page: Desi Hood Cars (Page ID: 61597092028976)
 */

const FB_CONFIG_KEY = 'dhc_facebook_page_autopost_v1';

let facebookPageState = {
  pageName: 'Desi Hood Cars',
  pageId: '61597092028976',
  pageUrl: 'https://www.facebook.com/profile.php?id=61597092028976',
  accessToken: '',
  envConfigured: false,
  autoPostBlogs: true,
  autoPostBloggerSync: false,
  autoPostCars: false,
  postMode: 'photo',
  lastPostAt: '',
  recentLogs: []
};

function loadFacebookPageConfig() {
  try {
    const raw = localStorage.getItem(FB_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      facebookPageState = {
        ...facebookPageState,
        ...parsed,
        pageId: parsed.pageId || '61597092028976',
        pageName: parsed.pageName || 'Desi Hood Cars',
        pageUrl: parsed.pageUrl || 'https://www.facebook.com/profile.php?id=61597092028976',
        recentLogs: Array.isArray(parsed.recentLogs) ? parsed.recentLogs.slice(0, 8) : []
      };
    }
  } catch {
    // ignore storage errors
  }
  updateFacebookPageUI();
  checkFacebookBackendStatus();
  return facebookPageState;
}

function saveFacebookPageConfig() {
  try {
    localStorage.setItem(FB_CONFIG_KEY, JSON.stringify(facebookPageState));
  } catch {
    // ignore storage errors
  }
  updateFacebookPageUI();
}

async function checkFacebookBackendStatus() {
  try {
    const res = await fetch('/api/facebook-post', { headers: { Accept: 'application/json' } });
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data?.envConfigured === 'boolean') {
      facebookPageState.envConfigured = data.envConfigured;
      updateFacebookPageUI();
    }
  } catch {
    // offline / local preview
  }
}

function isFacebookAutoPostReady() {
  return Boolean(facebookPageState.envConfigured || (facebookPageState.accessToken && facebookPageState.accessToken.trim()));
}

function addFacebookPostLog(entry) {
  facebookPageState.recentLogs = [
    {
      title: entry.title || 'Post',
      status: entry.status || 'ok',
      message: entry.message || '',
      postUrl: entry.postUrl || facebookPageState.pageUrl,
      at: new Date().toISOString()
    },
    ...(facebookPageState.recentLogs || [])
  ].slice(0, 8);
  saveFacebookPageConfig();
}

function updateFacebookPageUI() {
  const ready = isFacebookAutoPostReady();
  const btn = document.getElementById('btn-connect-facebook');
  if (btn) {
    if (ready) {
      btn.className = 'inline-flex items-center space-x-2 px-4 py-3 rounded-xl bg-blue-600 text-white font-extrabold text-xs uppercase tracking-wider transition-all shadow-lg shadow-blue-600/20';
      btn.innerHTML = `<i data-lucide="share-2" class="w-4 h-4"></i><span>FB Page Auto-Post ON</span>`;
    } else {
      btn.className = 'inline-flex items-center space-x-2 px-4 py-3 rounded-xl bg-blue-500/15 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 font-extrabold text-xs uppercase tracking-wider transition-all';
      btn.innerHTML = `<i data-lucide="share-2" class="w-4 h-4"></i><span>FB Page Auto-Post</span>`;
    }
  }

  const badge = document.getElementById('fb-status-badge');
  if (badge) {
    badge.textContent = ready
      ? (facebookPageState.envConfigured ? 'AUTO-POST ACTIVE (VERCEL ENV)' : 'AUTO-POST ACTIVE (TOKEN SET)')
      : 'TOKEN NEEDED';
    badge.className = ready
      ? 'px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-black uppercase'
      : 'px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black uppercase';
  }

  const adminBadge = document.getElementById('owner-fb-badge');
  const adminText = document.getElementById('owner-fb-status-text');
  if (adminBadge) {
    adminBadge.textContent = ready ? 'Auto-Post Ready' : 'Token Needed';
    adminBadge.className = ready
      ? 'px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black uppercase'
      : 'px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase';
  }
  if (adminText) {
    adminText.textContent = `Page: ${facebookPageState.pageName} • ID: ${facebookPageState.pageId} • ${ready ? 'Auto-posting new blogs (Title + 1st Image + Link)' : 'Add Page Access Token to enable automatic posting'}`;
  }

  renderFacebookPostLogs();
  renderFacebookPreparedPreview();
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function renderFacebookPreparedPreview() {
  const box = document.getElementById('fb-prepared-post-preview');
  if (!box) return;
  const p = facebookPageState.lastPreparedPost;
  if (!p || !p.title) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  const absImg = typeof toAbsoluteShareImageUrl === 'function'
    ? toAbsoluteShareImageUrl(p.image, p.title)
    : (p.image || 'https://desi-hood-cars.vercel.app/gallery/desi-hood-cars-brand.jpg?v=2');
  box.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <span class="text-[10px] font-black uppercase tracking-wider text-blue-300">Ready Facebook Page Payload (Title + 1st Picture + Link)</span>
      <span class="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${p.status === 'ok' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}">${p.status === 'ok' ? 'Posted' : 'Awaiting Token'}</span>
    </div>
    <div class="flex items-start gap-3">
      <img src="${escapeHtml(absImg)}" alt="${escapeHtml(p.title)}" class="w-20 h-14 rounded-xl object-cover border border-slate-700 shrink-0">
      <div class="min-w-0 text-[11px] space-y-1">
        <p class="font-bold text-white line-clamp-2">${escapeHtml(p.title)}</p>
        <p class="text-sky-400 truncate"><a href="${escapeHtml(p.shareUrl)}" target="_blank" rel="noopener noreferrer" class="hover:underline">${escapeHtml(p.shareUrl)}</a></p>
      </div>
    </div>
  `;
}

function renderFacebookPostLogs() {
  const el = document.getElementById('fb-post-logs');
  if (!el) return;
  const logs = facebookPageState.recentLogs || [];
  if (!logs.length) {
    el.innerHTML = `<p class="text-[11px] text-slate-500 italic">No Facebook Page auto-post attempts logged yet.</p>`;
    return;
  }
  el.innerHTML = logs.map(log => {
    const time = log.at ? new Date(log.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    const isOk = log.status === 'ok';
    return `
      <div class="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center justify-between gap-2 text-[11px]">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${isOk ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}">${isOk ? 'POSTED' : 'NEED TOKEN / ERR'}</span>
            <span class="font-bold text-white truncate">${escapeHtml(log.title)}</span>
          </div>
          <p class="text-slate-400 truncate mt-0.5">${escapeHtml(log.message)}</p>
        </div>
        <span class="text-[10px] text-slate-500 shrink-0">${escapeHtml(time)}</span>
      </div>
    `;
  }).join('');
}

function openFacebookConnectModal() {
  loadFacebookPageConfig();
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v || '';
  };
  const setChk = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(v);
  };

  setVal('fb-form-page-id', facebookPageState.pageId || '61597092028976');
  setVal('fb-form-token', facebookPageState.accessToken || '');
  setVal('fb-form-post-mode', facebookPageState.postMode || 'photo');
  setChk('fb-form-autopost-blogs', facebookPageState.autoPostBlogs !== false);
  setChk('fb-form-autopost-blogger', Boolean(facebookPageState.autoPostBloggerSync));
  setChk('fb-form-autopost-cars', Boolean(facebookPageState.autoPostCars));

  openModal('modal-facebook-connect');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function handleFacebookConfigSave(e) {
  e.preventDefault();
  facebookPageState.pageId = (document.getElementById('fb-form-page-id')?.value || '').replace(/[^\d]/g, '') || '61597092028976';
  facebookPageState.accessToken = (document.getElementById('fb-form-token')?.value || '').trim();
  facebookPageState.postMode = document.getElementById('fb-form-post-mode')?.value || 'photo';
  facebookPageState.autoPostBlogs = Boolean(document.getElementById('fb-form-autopost-blogs')?.checked);
  facebookPageState.autoPostBloggerSync = Boolean(document.getElementById('fb-form-autopost-blogger')?.checked);
  facebookPageState.autoPostCars = Boolean(document.getElementById('fb-form-autopost-cars')?.checked);
  facebookPageState.pageUrl = `https://www.facebook.com/profile.php?id=${facebookPageState.pageId}`;

  saveFacebookPageConfig();
  showToast('Facebook Settings Saved!', `Page ID ${facebookPageState.pageId} auto-post preferences updated.`, 'success');
  closeModal('modal-facebook-connect');
}

async function autoPublishBlogToFacebookPage(blog, manualTrigger = false) {
  if (!blog) return false;
  if (!manualTrigger && !facebookPageState.autoPostBlogs) return false;

  const firstImg = typeof getBlogThumbnailUrl === 'function' ? getBlogThumbnailUrl(blog) : (blog.image || '');
  const sharePayload = typeof buildBlogSharePayload === 'function' ? buildBlogSharePayload(blog) : null;
  const payload = {
    action: 'publish-blog',
    pageId: facebookPageState.pageId || '61597092028976',
    accessToken: facebookPageState.accessToken || '',
    postMode: facebookPageState.postMode || 'photo',
    blog: {
      id: blog.id,
      title: blog.title,
      excerpt: blog.excerpt || blog.carTag || '',
      carTag: blog.carTag || '',
      image: firstImg,
      images: blog.images || [firstImg],
      shareUrl: sharePayload?.url || `https://desi-hood-cars.vercel.app/share?article=${encodeURIComponent(blog.id || '')}`
    }
  };

  facebookPageState.lastPreparedPost = {
    title: blog.title,
    image: firstImg,
    shareUrl: payload.blog.shareUrl,
    status: 'pending'
  };

  try {
    const res = await fetch('/api/facebook-post', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      facebookPageState.lastPostAt = new Date().toISOString();
      facebookPageState.lastPreparedPost.status = 'ok';
      addFacebookPostLog({
        title: blog.title,
        status: 'ok',
        message: data.message || `Posted to ${facebookPageState.pageName}`,
        postUrl: data.postUrl
      });
      if (manualTrigger) {
        showToast('Posted to Facebook Page!', `Shared "${blog.title}" with 1st image & link on Desi Hood Cars Page.`, 'success');
      }
      return true;
    }

    const msg = data?.message || `HTTP ${res.status}`;
    facebookPageState.lastPreparedPost.status = 'error';
    addFacebookPostLog({
      title: blog.title,
      status: 'error',
      message: msg
    });
    if (manualTrigger) {
      showToast('Facebook Auto-Post Setup Needed', msg, 'warning');
      if (res.status === 503 || !isFacebookAutoPostReady()) {
        openFacebookConnectModal();
      }
    }
    return false;
  } catch (err) {
    const msg = err?.message || 'Facebook API endpoint unavailable locally.';
    addFacebookPostLog({
      title: blog.title,
      status: 'error',
      message: msg
    });
    if (manualTrigger) {
      showToast('Facebook Post Notice', msg, 'warning');
    }
    return false;
  }
}

async function testFacebookPageAutoPost() {
  facebookPageState.pageId = (document.getElementById('fb-form-page-id')?.value || '').replace(/[^\d]/g, '') || '61597092028976';
  facebookPageState.accessToken = (document.getElementById('fb-form-token')?.value || '').trim();
  facebookPageState.postMode = document.getElementById('fb-form-post-mode')?.value || 'photo';
  saveFacebookPageConfig();

  try {
    const res = await fetch('/api/facebook-post', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        action: 'test',
        pageId: facebookPageState.pageId,
        accessToken: facebookPageState.accessToken,
        postMode: facebookPageState.postMode
      })
    });
    const data = await res.json().catch(() => ({}));
    addFacebookPostLog({
      title: 'Test Post (Desi Hood Cars)',
      status: res.ok && data?.ok ? 'ok' : 'error',
      message: data?.message || `HTTP ${res.status}`,
      postUrl: data?.postUrl
    });
    showToast(
      res.ok && data?.ok ? 'Test Post Published!' : 'Facebook Token Needed',
      data?.message || 'Add your Page Access Token from Meta Developers.',
      res.ok && data?.ok ? 'success' : 'warning'
    );
  } catch (err) {
    showToast('Test Available on Live Vercel', 'Deploy to Vercel or configure FACEBOOK_PAGE_ACCESS_TOKEN to run live Graph API calls.', 'info');
  }
}

async function pushBlogToFacebookPageApi(blogId) {
  const blog = typeof findBlogOrNewsById === 'function'
    ? findBlogOrNewsById(blogId)
    : (appState.blogs || []).find(b => b.id === blogId);
  if (!blog) return;
  await autoPublishBlogToFacebookPage(blog, true);
}

async function autoPublishCarToFacebookPage(car, manualTrigger = false) {
  if (!car) return false;
  if (!manualTrigger && !facebookPageState.autoPostCars) return false;
  const firstImg = (Array.isArray(car.images) && car.images[0]) ? car.images[0] : (car.image || '');
  try {
    const res = await fetch('/api/facebook-post', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        action: 'publish-car',
        pageId: facebookPageState.pageId || '61597092028976',
        accessToken: facebookPageState.accessToken || '',
        postMode: facebookPageState.postMode || 'photo',
        car: {
          id: car.id,
          year: car.year,
          make: car.make,
          model: car.model,
          price: car.price,
          mileage: car.mileage,
          image: firstImg,
          images: car.images || [firstImg]
        }
      })
    });
    const data = await res.json().catch(() => ({}));
    addFacebookPostLog({
      title: `${car.year} ${car.make} ${car.model}`,
      status: res.ok && data?.ok ? 'ok' : 'error',
      message: data?.message || `HTTP ${res.status}`,
      postUrl: data?.postUrl
    });
    return Boolean(res.ok && data?.ok);
  } catch {
    return false;
  }
}
