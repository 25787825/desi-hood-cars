// Vercel Function: Facebook Page Auto-Post Integration (Graph API v21.0)
// Target Page: Desi Hood Cars (ID: 61597092028976)

const DEFAULT_PAGE_ID = '61597092028976';
const DEFAULT_PAGE_NAME = 'Desi Hood Cars';
const DEFAULT_PAGE_URL = 'https://www.facebook.com/profile.php?id=61597092028976';
const SITE_ORIGIN = 'https://desi-hood-cars.vercel.app';
const GRAPH_VERSION = 'v21.0';

function cleanPageId(raw = '') {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  return digits || DEFAULT_PAGE_ID;
}

function toAbsoluteImage(rawImg = '') {
  const val = String(rawImg || '').trim();
  if (!val) return `${SITE_ORIGIN}/gallery/desi-hood-cars-brand.jpg?v=2`;
  if (val.startsWith('data:')) return val;
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith('//')) return `https:${val}`;
  return `${SITE_ORIGIN}/${val.replace(/^\/+/, '')}`;
}

function buildBlogShareLink(blog = {}) {
  const params = new URLSearchParams({
    article: blog.id || '',
    title: String(blog.title || 'Desi Hood Cars Update').slice(0, 140),
    desc: String(blog.excerpt || blog.carTag || 'Latest automotive news on Desi Hood Cars.').slice(0, 220),
    img: toAbsoluteImage(blog.image || '')
  });
  return `${SITE_ORIGIN}/share?${params.toString()}`;
}

async function postPhotoWithDataUri({ pageId, token, dataUri, caption }) {
  const match = dataUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid uploaded image data format.');
  }
  const mimeType = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  const ext = mimeType.includes('png') ? 'png' : 'jpg';
  const form = new FormData();
  form.append('source', new Blob([buffer], { type: mimeType }), `desihood-blog.${ext}`);
  form.append('caption', caption);
  form.append('published', 'true');
  form.append('access_token', token);

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
    method: 'POST',
    body: form
  });
  return { res, data: await res.json().catch(() => ({})) };
}

async function postPhotoByUrl({ pageId, token, imageUrl, caption }) {
  const params = new URLSearchParams({
    url: imageUrl,
    caption,
    published: 'true',
    access_token: token
  });
  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });
  return { res, data: await res.json().catch(() => ({})) };
}

async function postFeedLink({ pageId, token, message, link }) {
  const params = new URLSearchParams({
    message,
    link,
    access_token: token
  });
  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/feed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });
  return { res, data: await res.json().catch(() => ({})) };
}

export default async function handler(req, res) {
  try {
    const envPageId = cleanPageId(process.env.FACEBOOK_PAGE_ID || DEFAULT_PAGE_ID);
    const envToken = String(process.env.FACEBOOK_PAGE_ACCESS_TOKEN || '').trim();

    if (req.method === 'GET') {
      return res.status(200).json({
        ok: true,
        pageId: envPageId,
        pageName: DEFAULT_PAGE_NAME,
        pageUrl: `https://www.facebook.com/profile.php?id=${envPageId}`,
        envConfigured: Boolean(envToken),
        requiredPermissions: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'],
        message: envToken
          ? `Connected to Facebook Page ${DEFAULT_PAGE_NAME} (${envPageId}) via Vercel Environment Variable.`
          : `Ready for Page ${DEFAULT_PAGE_NAME} (${envPageId}). Add FACEBOOK_PAGE_ACCESS_TOKEN in Vercel Environment Variables or Facebook Auto-Post Settings.`
      });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ ok: false, message: 'Method not allowed' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const action = String(body.action || 'publish-blog').trim();
    const pageId = cleanPageId(body.pageId || envPageId);
    const token = String(body.accessToken || envToken || '').trim();

    if (action === 'status') {
      if (!token) {
        return res.status(200).json({
          ok: true,
          connected: false,
          envConfigured: false,
          pageId,
          pageName: DEFAULT_PAGE_NAME,
          pageUrl: `https://www.facebook.com/profile.php?id=${pageId}`
        });
      }
      const checkRes = await fetch(
        `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}?fields=id,name,link&access_token=${encodeURIComponent(token)}`
      );
      const checkData = await checkRes.json().catch(() => ({}));
      if (!checkRes.ok || checkData?.error) {
        return res.status(400).json({
          ok: false,
          connected: false,
          pageId,
          message: checkData?.error?.message || `Facebook token check failed (HTTP ${checkRes.status}).`
        });
      }
      return res.status(200).json({
        ok: true,
        connected: true,
        envConfigured: Boolean(envToken),
        pageId: checkData.id || pageId,
        pageName: checkData.name || DEFAULT_PAGE_NAME,
        pageUrl: checkData.link || DEFAULT_PAGE_URL
      });
    }

    if (!token) {
      return res.status(503).json({
        ok: false,
        configured: false,
        pageId,
        pageUrl: DEFAULT_PAGE_URL,
        message: 'Facebook Page Access Token is missing. Set FACEBOOK_PAGE_ACCESS_TOKEN in Vercel Environment Variables or save a Page Access Token in Facebook Page Settings.'
      });
    }

    let title = '';
    let excerpt = '';
    let shareLink = `${SITE_ORIGIN}/auto-news-blogs`;
    let firstImage = `${SITE_ORIGIN}/gallery/desi-hood-cars-brand.jpg?v=2`;

    if (action === 'test') {
      title = 'Desi Hood Cars Website Auto-Post Connected';
      excerpt = 'Automatic Facebook Graph API publishing for Car Blogs & Auto News is live on Desi Hood Cars.';
      shareLink = `${SITE_ORIGIN}/auto-news-blogs`;
      firstImage = `${SITE_ORIGIN}/gallery/gallery-1.jpg`;
    } else if (action === 'publish-car' && body.car) {
      const car = body.car;
      title = `${car.year || ''} ${car.make || ''} ${car.model || ''} — Available on Desi Hood Cars`.trim();
      excerpt = car.summary || `Verified Showroom Vehicle • Mileage: ${Number(car.mileage || 0).toLocaleString()} mi • Price: $${Number(car.price || 0).toLocaleString()}`;
      shareLink = `${SITE_ORIGIN}/?car=${encodeURIComponent(car.id || '')}`;
      firstImage = toAbsoluteImage(car.image || (Array.isArray(car.images) ? car.images[0] : ''));
    } else {
      const blog = body.blog || {};
      title = String(blog.title || '').trim();
      excerpt = String(blog.excerpt || '').trim();
      if (!title) {
        return res.status(400).json({ ok: false, message: 'Blog title is required for Facebook Page publishing.' });
      }
      firstImage = toAbsoluteImage(
        (Array.isArray(blog.images) && blog.images[0]) ? blog.images[0] : (blog.image || '')
      );
      shareLink = blog.shareUrl || buildBlogShareLink({ ...blog, image: firstImage.startsWith('data:') ? '' : firstImage });
    }

    const postMode = String(body.postMode || 'photo');
    const captionLines = [
      title,
      excerpt ? `\n${excerpt}` : '',
      `\nRead Full Story: ${shareLink}`,
      '\n#DesiHoodCars #CarNews #AutoUpdates'
    ].filter(Boolean);
    const fullCaption = captionLines.join('\n').trim();

    let apiResult;
    if (postMode === 'link' && !firstImage.startsWith('data:')) {
      apiResult = await postFeedLink({ pageId, token, message: `${title}${excerpt ? '\n\n' + excerpt : ''}`, link: shareLink });
    } else if (firstImage.startsWith('data:')) {
      apiResult = await postPhotoWithDataUri({ pageId, token, dataUri: firstImage, caption: fullCaption });
    } else {
      apiResult = await postPhotoByUrl({ pageId, token, imageUrl: firstImage, caption: fullCaption });
      // Fallback cleanly to link post on /feed if remote photo fetch fails
      if (!apiResult.res.ok && apiResult.data?.error) {
        apiResult = await postFeedLink({ pageId, token, message: `${title}${excerpt ? '\n\n' + excerpt : ''}`, link: shareLink });
      }
    }

    const { res: fbRes, data: fbData } = apiResult;
    if (!fbRes.ok || fbData?.error) {
      return res.status(fbRes.status >= 400 ? fbRes.status : 502).json({
        ok: false,
        pageId,
        code: fbData?.error?.code,
        message: fbData?.error?.message || `Facebook Graph API returned HTTP ${fbRes.status}.`
      });
    }

    const postId = fbData.post_id || fbData.id || '';
    const postUrl = postId.includes('_')
      ? `https://www.facebook.com/${postId.replace('_', '/posts/')}`
      : DEFAULT_PAGE_URL;

    return res.status(200).json({
      ok: true,
      pageId,
      pageName: DEFAULT_PAGE_NAME,
      postId,
      postUrl,
      mode: firstImage.startsWith('data:') ? 'photo-upload' : postMode,
      message: `Published to Facebook Page "${DEFAULT_PAGE_NAME}" (${postId}).`
    });
  } catch (err) {
    console.error('api/facebook-post error:', err);
    return res.status(500).json({ ok: false, message: err?.message || 'Facebook Graph API publish error.' });
  }
}
