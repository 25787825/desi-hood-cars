/**
 * Desi Hood Cars — Manual Blogger Connection & Auto-Post Engine
 * Connects any Blogger site for automatic post importing (RSS/JSON/JSONP/API v3)
 * and auto-posting updates (OAuth API v3, Webhook bridge, Mail-to-Blogger, or 1-Click Composer).
 */

const BLOGGER_CONFIG_KEY = 'dhc_blogger_connection_v1';

const DEFAULT_BLOGGER_CONFIG = {
  connected: true,
  blogName: 'Desi Hood Cars (Blogger)',
  blogUrl: 'https://desihoodcar.blogspot.com',
  blogId: '7611037710736472845',
  apiKey: '',
  oauthToken: '',
  webhookUrl: '',
  mailToBloggerEmail: '',
  defaultCategory: 'Auto News & Updates',
  autoPullOnLoad: true,
  autoPushNewBlogs: true,
  autoPushNewCars: false
};

let bloggerState = {
  ...DEFAULT_BLOGGER_CONFIG,
  lastSyncedAt: '',
  lastSyncedCount: 0,
  lastSyncStatus: 'Ready to sync https://desihoodcar.blogspot.com',
  lastPushAt: '',
  recentPushLogs: [],
  isSyncing: false
};

function loadBloggerConfig() {
  try {
    const raw = localStorage.getItem(BLOGGER_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      bloggerState = {
        ...bloggerState,
        ...parsed,
        recentPushLogs: Array.isArray(parsed.recentPushLogs) ? parsed.recentPushLogs.slice(0, 8) : [],
        isSyncing: false
      };
    }
  } catch (err) {
    console.warn('Could not load Blogger connection config:', err);
  }
  updateBloggerConnectionUI();
  return bloggerState;
}

function saveBloggerConfig() {
  try {
    const { isSyncing, ...persist } = bloggerState;
    localStorage.setItem(BLOGGER_CONFIG_KEY, JSON.stringify(persist));
  } catch (err) {
    console.warn('Could not save Blogger connection config:', err);
  }
  updateBloggerConnectionUI();
}

function normalizeClientBloggerUrl(raw = '') {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withProto);
    let cleanPath = u.pathname.replace(/\/feeds\/posts\/.*$/i, '').replace(/\/+$/, '');
    if (/\.blogspot\.com$/i.test(u.hostname) || /\.\w+\/\d{4}\/\d{2}\//.test(`${u.hostname}${cleanPath}`)) {
      cleanPath = '';
    }
    return `${u.origin}${cleanPath}`;
  } catch {
    return '';
  }
}

function upgradeBloggerThumbClient(url = '') {
  if (!url) return '';
  let out = String(url).trim();
  if (out.startsWith('//')) out = `https:${out}`;
  if (/googleusercontent\.com|bp\.blogspot\.com|blogger\.googleusercontent\.com/i.test(out)) {
    out = out.replace(/\/s\d+(-[a-z0-9-]+)?\//i, '/s1200/');
    out = out.replace(/=s\d+(-[a-z0-9-]+)?$/i, '=s1200');
  }
  return out;
}

function stripBloggerHtmlClient(html = '') {
  const tmp = document.createElement('div');
  tmp.innerHTML = String(html || '');
  return (tmp.textContent || tmp.innerText || '').replace(/\s+/g, ' ').trim();
}

function extractFirstImgFromHtmlClient(html = '') {
  const m = String(html || '').match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
  return m && m[1] ? upgradeBloggerThumbClient(m[1]) : '';
}

function fetchBloggerJsonp(blogUrl) {
  return new Promise((resolve, reject) => {
    const cleanUrl = normalizeClientBloggerUrl(blogUrl);
    if (!cleanUrl) {
      reject(new Error('Invalid Blogger URL'));
      return;
    }
    const cbName = `__dhcBloggerCb_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const script = document.createElement('script');
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Blogger JSONP request timed out'));
    }, 6500);

    function cleanup() {
      clearTimeout(timer);
      try { delete window[cbName]; } catch { window[cbName] = undefined; }
      if (script.parentNode) script.parentNode.removeChild(script);
    }

    window[cbName] = (feedData) => {
      cleanup();
      try {
        const feed = feedData?.feed || {};
        const blogTitle = feed?.title?.$t || 'Connected Blogger';
        const blogId = String(feed?.id?.$t || '').match(/blog-(\d+)/i)?.[1] || '';
        const entries = Array.isArray(feed.entry) ? feed.entry : [];
        const posts = entries.slice(0, 15).map((entry, idx) => {
          const rawId = String(entry?.id?.$t || `post-${idx}`);
          const postId = rawId.match(/post-(\d+)/i)?.[1] || String(idx);
          const htmlContent = entry?.content?.$t || entry?.summary?.$t || '';
          const links = Array.isArray(entry?.link) ? entry.link : [];
          const altLink = links.find(l => l.rel === 'alternate')?.href || cleanUrl;
          const mediaThumb = entry?.media$thumbnail?.url ? upgradeBloggerThumbClient(entry.media$thumbnail.url) : '';
          const firstImg = extractFirstImgFromHtmlClient(htmlContent) || mediaThumb;
          const textContent = stripBloggerHtmlClient(htmlContent);
          const publishedRaw = entry?.published?.$t || entry?.updated?.$t || '';
          return {
            id: `blogger-${postId}`,
            remoteId: postId,
            title: entry?.title?.$t || 'Blogger Update',
            url: altLink,
            author: entry?.author?.[0]?.name?.$t || blogTitle,
            publishedDate: publishedRaw ? publishedRaw.split('T')[0] : new Date().toISOString().split('T')[0],
            labels: Array.isArray(entry?.category) ? entry.category.map(c => c.term).filter(Boolean) : [],
            image: firstImg,
            excerpt: textContent.slice(0, 220) || (entry?.title?.$t || ''),
            content: textContent || (entry?.title?.$t || ''),
            htmlContent
          };
        });
        resolve({ ok: true, method: 'blogger-jsonp', blogTitle, blogId, posts });
      } catch (parseErr) {
        reject(parseErr);
      }
    };

    script.src = `${cleanUrl}/feeds/posts/default?alt=json-in-script&max-results=15&callback=${cbName}`;
    script.onerror = () => {
      cleanup();
      reject(new Error('Could not reach Blogger feed script'));
    };
    document.head.appendChild(script);
  });
}

function addBloggerActivityLog(entry) {
  bloggerState.recentPushLogs = [
    {
      title: entry.title || 'Update',
      direction: entry.direction || 'push',
      method: entry.method || 'manual',
      status: entry.status || 'ok',
      message: entry.message || '',
      url: entry.url || '',
      at: new Date().toISOString()
    },
    ...(bloggerState.recentPushLogs || [])
  ].slice(0, 8);
  saveBloggerConfig();
}

function getBloggerPushCapabilityLabel() {
  if (bloggerState.blogId && bloggerState.oauthToken) return 'Auto-Post API v3 Ready';
  if (bloggerState.webhookUrl) return 'Auto-Post Webhook Ready';
  if (bloggerState.mailToBloggerEmail) return 'Mail-to-Blogger Ready';
  return 'Auto-Pull Sync Ready (Add Webhook/Token/Mail for Auto-Push)';
}

function updateBloggerConnectionUI() {
  const btn = document.getElementById('btn-connect-blogger');
  if (btn) {
    if (bloggerState.connected && bloggerState.blogUrl) {
      btn.className = 'inline-flex items-center space-x-2 px-4 py-3 rounded-xl bg-orange-500 text-slate-950 font-extrabold text-xs uppercase tracking-wider transition-all shadow-lg shadow-orange-500/20';
      btn.innerHTML = `<i data-lucide="rss" class="w-4 h-4"></i><span>Blogger Connected</span>`;
    } else {
      btn.className = 'inline-flex items-center space-x-2 px-4 py-3 rounded-xl bg-orange-500/15 hover:bg-orange-500 text-orange-400 hover:text-slate-950 border border-orange-500/30 font-extrabold text-xs uppercase tracking-wider transition-all';
      btn.innerHTML = `<i data-lucide="rss" class="w-4 h-4"></i><span>Connect Blogger</span>`;
    }
  }

  const banner = document.getElementById('blogger-connection-banner');
  if (banner) {
    if (bloggerState.connected && bloggerState.blogUrl) {
      banner.classList.remove('hidden');
      const titleEl = document.getElementById('blogger-banner-name');
      const metaEl = document.getElementById('blogger-banner-meta');
      if (titleEl) titleEl.textContent = `${bloggerState.blogName || 'Connected Blogger'} (${bloggerState.blogUrl})`;
      if (metaEl) {
        const syncTime = bloggerState.lastSyncedAt
          ? new Date(bloggerState.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : 'Pending';
        metaEl.textContent = `${bloggerState.lastSyncedCount || 0} Blogger posts synced • Last Sync: ${syncTime} • ${getBloggerPushCapabilityLabel()}`;
      }
    } else {
      banner.classList.add('hidden');
    }
  }

  const adminBadge = document.getElementById('owner-blogger-badge');
  const adminText = document.getElementById('owner-blogger-status-text');
  if (adminBadge) {
    if (bloggerState.connected && bloggerState.blogUrl) {
      adminBadge.textContent = 'Connected';
      adminBadge.className = 'px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black uppercase';
    } else {
      adminBadge.textContent = 'Not Connected';
      adminBadge.className = 'px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-black uppercase';
    }
  }
  if (adminText) {
    adminText.textContent = bloggerState.connected && bloggerState.blogUrl
      ? `${bloggerState.blogName || 'Blogger'} • ${bloggerState.blogUrl} • ${getBloggerPushCapabilityLabel()}`
      : 'Connect your Blogger blog manually for automatic post importing & instant auto-post publishing.';
  }

  renderBloggerPushLogs();
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function renderBloggerPushLogs() {
  const el = document.getElementById('blogger-push-logs');
  if (!el) return;
  const logs = bloggerState.recentPushLogs || [];
  if (!logs.length) {
    el.innerHTML = `<p class="text-[11px] text-slate-500 italic">No Blogger sync or auto-post logs yet.</p>`;
    return;
  }
  el.innerHTML = logs.map(log => {
    const time = log.at ? new Date(log.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    const isOk = log.status === 'ok';
    return `
      <div class="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center justify-between gap-2 text-[11px]">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${isOk ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}">${escapeHtml(log.direction)}</span>
            <span class="font-bold text-white truncate">${escapeHtml(log.title)}</span>
          </div>
          <p class="text-slate-400 truncate mt-0.5">${escapeHtml(log.message)} (${escapeHtml(log.method)})</p>
        </div>
        <span class="text-[10px] text-slate-500 shrink-0">${escapeHtml(time)}</span>
      </div>
    `;
  }).join('');
}

function openBloggerConnectModal() {
  loadBloggerConfig();
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val || '';
  };
  const setChk = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(val);
  };

  setVal('blogger-form-name', bloggerState.blogName || (!bloggerState.connected ? '' : DEFAULT_BLOGGER_CONFIG.blogName));
  setVal('blogger-form-url', bloggerState.blogUrl || (!bloggerState.connected ? DEFAULT_BLOGGER_CONFIG.blogUrl : ''));
  setVal('blogger-form-id', bloggerState.blogId || (!bloggerState.connected ? DEFAULT_BLOGGER_CONFIG.blogId : ''));
  setVal('blogger-form-apikey', bloggerState.apiKey);
  setVal('blogger-form-category', bloggerState.defaultCategory || 'Auto News & Updates');
  setChk('blogger-form-autopull', bloggerState.autoPullOnLoad !== false);
  setChk('blogger-form-autopush-blogs', bloggerState.autoPushNewBlogs !== false);
  setChk('blogger-form-autopush-cars', Boolean(bloggerState.autoPushNewCars));
  setVal('blogger-form-oauthtoken', bloggerState.oauthToken);
  setVal('blogger-form-webhook', bloggerState.webhookUrl);
  setVal('blogger-form-mailto', bloggerState.mailToBloggerEmail);

  const badge = document.getElementById('blogger-modal-status-badge');
  if (badge) {
    badge.textContent = bloggerState.connected ? 'CONNECTED & ACTIVE' : 'MANUAL SETUP';
    badge.className = bloggerState.connected
      ? 'px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-black uppercase'
      : 'px-2.5 py-0.5 rounded-full bg-orange-500/20 border border-orange-500/40 text-orange-300 text-[10px] font-black uppercase';
  }

  renderBloggerPushLogs();
  openModal('modal-blogger-connect');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function readBloggerFormIntoState() {
  const urlVal = normalizeClientBloggerUrl(document.getElementById('blogger-form-url')?.value || '');
  bloggerState.blogName = (document.getElementById('blogger-form-name')?.value || '').trim() || (urlVal ? urlVal.replace(/^https?:\/\//, '') : 'My Blogger');
  bloggerState.blogUrl = urlVal;
  bloggerState.blogId = (document.getElementById('blogger-form-id')?.value || '').trim();
  bloggerState.apiKey = (document.getElementById('blogger-form-apikey')?.value || '').trim();
  bloggerState.defaultCategory = document.getElementById('blogger-form-category')?.value || 'Auto News & Updates';
  bloggerState.autoPullOnLoad = Boolean(document.getElementById('blogger-form-autopull')?.checked);
  bloggerState.autoPushNewBlogs = Boolean(document.getElementById('blogger-form-autopush-blogs')?.checked);
  bloggerState.autoPushNewCars = Boolean(document.getElementById('blogger-form-autopush-cars')?.checked);
  bloggerState.oauthToken = (document.getElementById('blogger-form-oauthtoken')?.value || '').trim();
  bloggerState.webhookUrl = (document.getElementById('blogger-form-webhook')?.value || '').trim();
  bloggerState.mailToBloggerEmail = (document.getElementById('blogger-form-mailto')?.value || '').trim();
  bloggerState.connected = Boolean(urlVal || (bloggerState.blogId && bloggerState.oauthToken) || bloggerState.webhookUrl || bloggerState.mailToBloggerEmail);
}

async function handleBloggerConnectSubmit(e) {
  e.preventDefault();
  readBloggerFormIntoState();
  if (!bloggerState.connected) {
    showToast('Blogger URL Required', 'Enter your Blogger blog URL (e.g. https://yourblog.blogspot.com) or publishing credentials.', 'error');
    return;
  }

  saveBloggerConfig();
  showToast('Blogger Connected!', `${bloggerState.blogName} saved for automatic post updates.`, 'success');

  if (bloggerState.blogUrl) {
    await syncConnectedBloggerPosts(true);
  }
  closeModal('modal-blogger-connect');
}

function disconnectBloggerAccount() {
  bloggerState.connected = false;
  bloggerState.blogName = '';
  bloggerState.blogUrl = '';
  bloggerState.blogId = '';
  bloggerState.apiKey = '';
  bloggerState.oauthToken = '';
  bloggerState.webhookUrl = '';
  bloggerState.mailToBloggerEmail = '';
  bloggerState.lastSyncedCount = 0;
  bloggerState.lastSyncStatus = 'Disconnected';
  if (typeof newsroomState !== 'undefined' && Array.isArray(newsroomState.stories)) {
    newsroomState.stories = newsroomState.stories.filter(s => !s.isBloggerStory);
  }
  saveBloggerConfig();
  if (typeof renderBlogs === 'function') renderBlogs();
  closeModal('modal-blogger-connect');
  showToast('Blogger Disconnected', 'Manual Blogger connection removed.', 'info');
}

let bloggerPollTimer = null;
function ensureBloggerAutoPolling() {
  if (bloggerPollTimer) return;
  bloggerPollTimer = setInterval(() => {
    if (bloggerState.connected && bloggerState.autoPullOnLoad && !bloggerState.isSyncing && document.visibilityState !== 'hidden') {
      syncConnectedBloggerPosts(false);
    }
  }, 60 * 1000);
}

async function syncConnectedBloggerPosts(manualTrigger = false) {
  if (bloggerState.isSyncing) return;
  if (!bloggerState.connected || (!bloggerState.blogUrl && !(bloggerState.blogId && bloggerState.apiKey))) {
    if (manualTrigger) {
      showToast('Connect Blogger First', 'Enter a Blogger URL in Connect Blogger setup.', 'info');
    }
    return;
  }

  bloggerState.isSyncing = true;
  let data = null;

  try {
    try {
      const apiRes = await fetch('/api/blogger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          action: 'pull',
          blogUrl: bloggerState.blogUrl,
          blogId: bloggerState.blogId,
          apiKey: bloggerState.apiKey
        })
      });
      if (apiRes.ok) {
        const json = await apiRes.json();
        if (json?.ok && Array.isArray(json.posts)) data = json;
      }
    } catch {
      // Static local preview fallback below
    }

    if (!data && bloggerState.blogUrl) {
      data = await fetchBloggerJsonp(bloggerState.blogUrl);
    }

    if (!data || !data.ok) {
      throw new Error(data?.message || 'Unable to fetch posts from connected Blogger URL.');
    }

    if (data.blogId && !bloggerState.blogId) {
      bloggerState.blogId = data.blogId;
    }
    if (data.blogTitle && (!bloggerState.blogName || bloggerState.blogName.includes('.'))) {
      bloggerState.blogName = data.blogTitle;
    }

    const posts = Array.isArray(data.posts) ? data.posts : [];
    const deletedIds = typeof getDeletedBlogIds === 'function' ? getDeletedBlogIds() : new Set();
    const existingIds = new Set((appState.blogs || []).map(b => b.id));
    let addedCount = 0;
    const syncedNewsroomStories = [];

    posts.forEach((post, idx) => {
      if (deletedIds.has(post.id)) return;
      const firstPic = post.image || (typeof pickAutoNewsCoverImage === 'function'
        ? pickAutoNewsCoverImage(post.title, 'auto-industry', idx)
        : 'gallery/gallery-1.jpg');

      const mapped = {
        id: post.id,
        title: post.title,
        category: bloggerState.defaultCategory || 'Auto News & Updates',
        author: `${post.author || bloggerState.blogName} (Blogger)`,
        carTag: (post.labels && post.labels[0]) ? post.labels[0] : 'Blogger Auto Post',
        sourceUrl: post.url || bloggerState.blogUrl,
        readTime: 'Blogger Sync',
        publishedDate: post.publishedDate || new Date().toISOString().split('T')[0],
        image: firstPic,
        images: [firstPic],
        excerpt: post.excerpt || post.title,
        content: post.content || post.excerpt || post.title,
        isBloggerPost: true
      };

      syncedNewsroomStories.push({
        id: `desihood-blogger-${post.remoteId || idx}`,
        targetBlogId: mapped.id,
        brandId: 'desihood-blogger',
        brand: 'Desi Hood Blogger',
        title: mapped.title,
        link: mapped.sourceUrl,
        image: firstPic,
        publishedDate: mapped.publishedDate,
        timestamp: post.publishedRaw ? new Date(post.publishedRaw).getTime() : Date.now(),
        sourceName: bloggerState.blogName || 'Blogspot',
        sourceUrl: bloggerState.blogUrl,
        relatedHeadlines: mapped.excerpt ? [mapped.excerpt] : [],
        isBloggerStory: true
      });

      if (!existingIds.has(mapped.id)) {
        addedCount++;
        appState.blogs.unshift(mapped);
        if (typeof autoPublishBlogToFacebookPage === 'function' && typeof facebookPageState !== 'undefined' && facebookPageState.autoPostBloggerSync && typeof isFacebookAutoPostReady === 'function' && isFacebookAutoPostReady()) {
          autoPublishBlogToFacebookPage(mapped, false);
        }
      } else {
        const existingIdx = appState.blogs.findIndex(b => b.id === mapped.id);
        if (existingIdx !== -1) {
          appState.blogs[existingIdx] = { ...appState.blogs[existingIdx], ...mapped };
        }
      }
    });

    if (typeof newsroomState !== 'undefined') {
      const existingRss = (newsroomState.stories || []).filter(s => !s.isBloggerStory && s.brandId !== 'desihood-blogger');
      const blogLinks = new Set(syncedNewsroomStories.map(s => s.link));
      newsroomState.stories = [
        ...syncedNewsroomStories,
        ...existingRss.filter(s => !blogLinks.has(s.link))
      ];
      if (!newsroomState.syncedAt) {
        newsroomState.syncedAt = new Date().toISOString();
      }
      const statusEl = document.getElementById('newsroom-sync-status');
      if (statusEl) {
        const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        statusEl.textContent = `${newsroomState.stories.length} Stories (Blogger + Live Newsroom) • ${timeLabel}`;
      }
    }

    ensureBloggerAutoPolling();
    bloggerState.lastSyncedAt = new Date().toISOString();
    bloggerState.lastSyncedCount = posts.length;
    bloggerState.lastSyncStatus = `Synced ${posts.length} posts (${addedCount} new)`;
    saveBloggerConfig();

    if (typeof saveAllState === 'function') saveAllState();
    if (typeof renderBlogs === 'function') renderBlogs();
    if (typeof renderBrowseMoreBlogsPreview === 'function') renderBrowseMoreBlogsPreview();
    if (window.__pendingDeepArticleId && typeof findBlogOrNewsById === 'function' && findBlogOrNewsById(window.__pendingDeepArticleId)) {
      const targetId = window.__pendingDeepArticleId;
      window.__pendingDeepArticleId = null;
      openBlogDetailModal(targetId);
    }

    addBloggerActivityLog({
      direction: 'pull',
      title: bloggerState.blogName || bloggerState.blogUrl,
      method: data.method || 'blogger-feed',
      status: 'ok',
      message: `${posts.length} post(s) fetched, ${addedCount} new`
    });

    if (manualTrigger) {
      showToast('Blogger Synced!', `Loaded ${posts.length} posts from ${bloggerState.blogName} (${addedCount} new).`, 'success');
    }
  } catch (err) {
    bloggerState.lastSyncStatus = err?.message || 'Sync failed';
    saveBloggerConfig();
    addBloggerActivityLog({
      direction: 'pull',
      title: bloggerState.blogName || bloggerState.blogUrl || 'Blogger Sync',
      method: 'feed',
      status: 'error',
      message: err?.message || 'Could not sync Blogger feed'
    });
    if (manualTrigger) {
      showToast('Blogger Sync Issue', err?.message || 'Make sure your Blogger URL is public (e.g. https://name.blogspot.com).', 'error');
    }
  } finally {
    bloggerState.isSyncing = false;
  }
}

function buildBloggerHtmlForBlog(blog) {
  const thumb = typeof getBlogThumbnailUrl === 'function' ? getBlogThumbnailUrl(blog) : (blog.image || 'gallery/gallery-1.jpg');
  const absImg = typeof toAbsoluteShareImageUrl === 'function' ? toAbsoluteShareImageUrl(thumb) : thumb;
  const siteLink = typeof buildBlogSharePayload === 'function'
    ? buildBlogSharePayload(blog).shareUrl
    : 'https://desi-hood-cars.vercel.app/auto-news-blogs';
  const bodyHtml = String(blog.content || blog.excerpt || '')
    .split(/\n+/)
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => `<p>${p.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
    .join('\n');

  return {
    title: blog.title,
    labels: [blog.category || 'Auto News', blog.carTag || 'Desi Hood Cars'].filter(Boolean),
    image: absImg,
    excerpt: blog.excerpt || blog.title,
    sourceUrl: siteLink,
    htmlContent: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;">
        <p><img src="${absImg}" alt="${(blog.title || '').replace(/"/g, '')}" style="max-width:100%;border-radius:12px;" /></p>
        ${bodyHtml}
        <p><strong>Published via Desi Hood Cars:</strong> <a href="${siteLink}" target="_blank" rel="noopener">${siteLink}</a></p>
      </div>
    `.trim()
  };
}

function buildBloggerHtmlForCar(car) {
  const dealer = (appState?.dealers || []).find(d => d.id === car.dealerId) || { name: 'Desi Hood Showroom', city: 'Pakistan', phone: '+923435972004' };
  const usdPrice = `$${Number(car.price || 0).toLocaleString()}`;
  const pkrPrice = `PKR ${Math.round((Number(car.price || 0)) * 278).toLocaleString()}`;
  const imgs = Array.isArray(car.images) && car.images.length ? car.images : [car.image];
  const imgTags = imgs.slice(0, 8).map((src, i) => {
    const abs = typeof toAbsoluteShareImageUrl === 'function' ? toAbsoluteShareImageUrl(src) : src;
    return `<img src="${abs}" alt="${car.year} ${car.make} ${car.model} photo ${i + 1}" style="max-width:100%;margin-bottom:10px;border-radius:10px;" />`;
  }).join('\n');
  const firstAbs = typeof toAbsoluteShareImageUrl === 'function' ? toAbsoluteShareImageUrl(imgs[0]) : imgs[0];
  const carUrl = `https://desi-hood-cars.vercel.app/?car=${encodeURIComponent(car.id)}`;

  return {
    title: `${car.year} ${car.make} ${car.model} For Sale — ${pkrPrice} (${usdPrice}) | Desi Hood Cars`,
    labels: [car.make, car.condition || 'Used', 'Desi Hood Cars', dealer.city || 'Pakistan'].filter(Boolean),
    image: firstAbs,
    excerpt: `${car.year} ${car.make} ${car.model} • ${car.mileage?.toLocaleString() || 0} mi • ${car.engine || car.fuelType} • ${pkrPrice}`,
    sourceUrl: carUrl,
    htmlContent: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;">
        <h2>${car.year} ${car.make} ${car.model} — ${pkrPrice} (${usdPrice})</h2>
        <p>${imgTags}</p>
        <ul>
          <li><strong>Price:</strong> ${pkrPrice} (${usdPrice})</li>
          <li><strong>Mileage / KM:</strong> ${Number(car.kilometers || Math.round((car.mileage || 0) * 1.609)).toLocaleString()} km (${Number(car.mileage || 0).toLocaleString()} mi)</li>
          <li><strong>Engine:</strong> ${car.engine || car.fuelType || 'N/A'} | <strong>Transmission:</strong> ${car.transmission || 'Automatic'}</li>
          <li><strong>Color &amp; Condition:</strong> ${car.color || 'Showroom'} • ${car.condition || 'Verified'}</li>
          <li><strong>Dealer:</strong> ${dealer.name} (${dealer.city}) — WhatsApp/Call: ${dealer.phone}</li>
        </ul>
        <p>${(car.description || '').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
        <p><a href="${carUrl}" target="_blank" rel="noopener">View Full Listing on Desi Hood Cars</a></p>
      </div>
    `.trim()
  };
}

async function autoPushUpdateToBlogger(postPayload, manualTrigger = false) {
  const hasRemoteTarget = Boolean(
    (bloggerState.blogId && bloggerState.oauthToken) ||
    bloggerState.webhookUrl ||
    bloggerState.mailToBloggerEmail
  );

  if (!hasRemoteTarget) {
    if (manualTrigger) {
      try {
        await navigator.clipboard?.writeText(postPayload.htmlContent);
      } catch {}
      addBloggerActivityLog({
        direction: 'push',
        title: postPayload.title,
        method: 'html-clipboard',
        status: 'ok',
        message: 'Blogger HTML copied — opening Blogger composer'
      });
      const targetUrl = bloggerState.blogId
        ? `https://www.blogger.com/blog/posts/${encodeURIComponent(bloggerState.blogId)}`
        : 'https://www.blogger.com/';
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      showToast('Ready for Blogger!', 'Formatted Blogger HTML copied! Opening Blogger so you can paste & publish in 1 click.', 'info');
    }
    return false;
  }

  try {
    const res = await fetch('/api/blogger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        action: 'publish',
        config: {
          blogId: bloggerState.blogId,
          blogUrl: bloggerState.blogUrl,
          oauthToken: bloggerState.oauthToken,
          webhookUrl: bloggerState.webhookUrl,
          mailToBloggerEmail: bloggerState.mailToBloggerEmail
        },
        post: postPayload
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      bloggerState.lastPushAt = new Date().toISOString();
      addBloggerActivityLog({
        direction: 'push',
        title: postPayload.title,
        method: data.method || 'auto-post',
        status: 'ok',
        message: data.message || 'Auto-posted to Blogger',
        url: data.remoteUrl || bloggerState.blogUrl
      });
      if (manualTrigger) {
        showToast('Posted to Blogger!', data.message || 'Your update is now live on Blogger.', 'success');
      }
      return true;
    }
    throw new Error(data?.message || `HTTP ${res.status}`);
  } catch (err) {
    addBloggerActivityLog({
      direction: 'push',
      title: postPayload.title,
      method: 'auto-post',
      status: 'error',
      message: err?.message || 'Push failed'
    });
    if (manualTrigger) {
      showToast('Blogger Auto-Post Notice', err?.message || 'Could not auto-push right now.', 'warning');
    }
    return false;
  }
}

async function testBloggerAutoPost() {
  readBloggerFormIntoState();
  saveBloggerConfig();
  const samplePayload = {
    title: 'Desi Hood Cars Auto-Post Connection Test',
    labels: ['Desi Hood Cars', 'Auto Updates'],
    image: 'https://desi-hood-cars.vercel.app/gallery/gallery-1.jpg',
    excerpt: 'Automatic connection test between Desi Hood Cars and your Blogger blog.',
    sourceUrl: 'https://desi-hood-cars.vercel.app/auto-news-blogs',
    htmlContent: `<p><strong>Desi Hood Cars</strong> successfully connected for automatic post updates.</p><p><img src="https://desi-hood-cars.vercel.app/gallery/gallery-1.jpg" alt="Desi Hood Cars" style="max-width:100%;border-radius:12px;" /></p><p><a href="https://desi-hood-cars.vercel.app/auto-news-blogs">Visit Desi Hood Cars Newsroom</a></p>`
  };
  await autoPushUpdateToBlogger(samplePayload, true);
}

async function pushBlogToBlogger(blogId) {
  const blog = typeof findBlogOrNewsById === 'function'
    ? findBlogOrNewsById(blogId)
    : (appState.blogs || []).find(b => b.id === blogId);
  if (!blog) return;
  const payload = buildBloggerHtmlForBlog(blog);
  await autoPushUpdateToBlogger(payload, true);
}

async function pushCarToBlogger(carId) {
  const car = (appState.cars || []).find(c => c.id === carId);
  if (!car) return;
  const payload = buildBloggerHtmlForCar(car);
  await autoPushUpdateToBlogger(payload, true);
}
