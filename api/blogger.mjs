// Vercel Function: Manual Blogger Connection (Auto-Pull Feed & Auto-Post Publisher)

function isPrivateOrBlockedHost(hostname = '') {
  const host = String(hostname || '').toLowerCase().trim();
  if (!host) return true;
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0') return true;
  if (host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (/^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  return false;
}

function normalizeBlogUrl(rawUrl = '') {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (!['http:', 'https:'].includes(parsed.protocol)) return '';
    if (isPrivateOrBlockedHost(parsed.hostname)) return '';
    let cleanPath = parsed.pathname.replace(/\/feeds\/posts\/.*$/i, '').replace(/\/+$/, '');
    if (/\.blogspot\.com$/i.test(parsed.hostname) || /\.\w+\/\d{4}\/\d{2}\//.test(`${parsed.hostname}${cleanPath}`)) {
      cleanPath = '';
    }
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return '';
  }
}

function normalizeSafeHttpsUrl(rawUrl = '') {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (isPrivateOrBlockedHost(parsed.hostname)) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function decodeHtml(str = '') {
  return String(str)
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .trim();
}

function stripHtmlToText(html = '') {
  return decodeHtml(
    String(html || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<\/(?:p|div|li|h[1-6]|br|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function upgradeBloggerThumbSize(url = '') {
  if (!url) return '';
  let out = String(url).trim();
  if (out.startsWith('//')) out = `https:${out}`;
  if (/googleusercontent\.com|bp\.blogspot\.com|blogger\.googleusercontent\.com/i.test(out)) {
    out = out.replace(/\/s\d+(-[a-z0-9-]+)?\//i, '/s1200/');
    out = out.replace(/=s\d+(-[a-z0-9-]+)?$/i, '=s1200');
  }
  return out;
}

function extractFirstImageFromHtml(html = '') {
  const m = String(html || '').match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
  return m && m[1] ? upgradeBloggerThumbSize(decodeHtml(m[1])) : '';
}

function parseJsonFeedPosts(feedJson, fallbackUrl) {
  const feed = feedJson?.feed || {};
  const blogTitle = feed?.title?.$t || 'Connected Blogger';
  const rawBlogId = String(feed?.id?.$t || '').match(/blog-(\d+)/i)?.[1] || '';
  const entries = Array.isArray(feed.entry) ? feed.entry : [];

  const posts = entries.slice(0, 15).map((entry, idx) => {
    const rawId = String(entry?.id?.$t || `post-${idx}`);
    const postId = rawId.match(/post-(\d+)/i)?.[1] || rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(-28);
    const title = decodeHtml(entry?.title?.$t || 'Untitled Blogger Update');
    const htmlContent = entry?.content?.$t || entry?.summary?.$t || '';
    const textContent = stripHtmlToText(htmlContent);
    const links = Array.isArray(entry?.link) ? entry.link : [];
    const altLink = links.find(l => l.rel === 'alternate')?.href || fallbackUrl;
    const mediaThumb = entry?.media$thumbnail?.url ? upgradeBloggerThumbSize(entry.media$thumbnail.url) : '';
    const firstImg = extractFirstImageFromHtml(htmlContent) || mediaThumb;
    const author = entry?.author?.[0]?.name?.$t || blogTitle;
    const publishedRaw = entry?.published?.$t || entry?.updated?.$t || '';
    const publishedDate = publishedRaw ? publishedRaw.split('T')[0] : new Date().toISOString().split('T')[0];
    const labels = Array.isArray(entry?.category) ? entry.category.map(c => c.term).filter(Boolean) : [];

    return {
      id: `blogger-${postId}`,
      remoteId: postId,
      title,
      url: altLink,
      author,
      publishedDate,
      publishedRaw,
      labels,
      image: firstImg,
      excerpt: textContent.slice(0, 220) || title,
      content: textContent || title,
      htmlContent
    };
  });

  return { ok: true, method: 'blogger-json-feed', blogTitle, blogId: rawBlogId, posts };
}

function parseAtomXmlPosts(xml = '', fallbackUrl = '') {
  const blogTitleMatch = xml.match(/<feed[\s\S]*?<title[^>]*>([\s\S]*?)<\/title>/i);
  const blogTitle = blogTitleMatch ? decodeHtml(blogTitleMatch[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')) : 'Connected Blogger';
  const entryRe = /<entry>([\s\S]*?)<\/entry>/gi;
  const posts = [];
  let m;

  while ((m = entryRe.exec(xml)) !== null && posts.length < 15) {
    const block = m[1];
    const extract = (tag) => {
      const r = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
      const hit = block.match(r);
      return hit ? hit[1].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1').trim() : '';
    };
    const rawId = extract('id');
    const postId = rawId.match(/post-(\d+)/i)?.[1] || String(posts.length + 1);
    const title = decodeHtml(extract('title')) || 'Untitled Blogger Update';
    const rawHtml = decodeHtml(extract('content') || extract('summary'));
    const textContent = stripHtmlToText(rawHtml);
    const linkMatch = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)
      || block.match(/<link[^>]*href=["']([^"']+)["']/i);
    const altLink = linkMatch ? decodeHtml(linkMatch[1]) : fallbackUrl;
    const thumbMatch = block.match(/<media:thumbnail[^>]*url=["']([^"']+)["']/i);
    const firstImg = extractFirstImageFromHtml(rawHtml) || (thumbMatch ? upgradeBloggerThumbSize(decodeHtml(thumbMatch[1])) : '');
    const author = decodeHtml(extract('name')) || blogTitle;
    const publishedRaw = extract('published') || extract('updated');
    const publishedDate = publishedRaw ? publishedRaw.split('T')[0] : new Date().toISOString().split('T')[0];

    const labels = [];
    const catRe = /<category[^>]*term=["']([^"']+)["']/gi;
    let cm;
    while ((cm = catRe.exec(block)) !== null) {
      labels.push(decodeHtml(cm[1]));
    }

    posts.push({
      id: `blogger-${postId}`,
      remoteId: postId,
      title,
      url: altLink,
      author,
      publishedDate,
      publishedRaw,
      labels,
      image: firstImg,
      excerpt: textContent.slice(0, 220) || title,
      content: textContent || title,
      htmlContent: rawHtml
    });
  }

  return { ok: true, method: 'blogger-atom-xml', blogTitle, blogId: '', posts };
}

async function handlePull({ blogUrl, blogId, apiKey }) {
  const safeUrl = normalizeBlogUrl(blogUrl);
  const cleanId = String(blogId || '').replace(/[^\d]/g, '');
  const cleanKey = String(apiKey || '').trim();

  if (cleanId && cleanKey) {
    const apiEndpoint = `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(cleanId)}/posts?key=${encodeURIComponent(cleanKey)}&maxResults=15&fetchImages=true&fetchBodies=true`;
    const r = await fetch(apiEndpoint, { headers: { Accept: 'application/json' } });
    if (r.ok) {
      const data = await r.json();
      const items = Array.isArray(data.items) ? data.items : [];
      const posts = items.map((item, idx) => {
        const htmlContent = item.content || '';
        const textContent = stripHtmlToText(htmlContent);
        const firstImg = (Array.isArray(item.images) && item.images[0]?.url ? upgradeBloggerThumbSize(item.images[0].url) : '')
          || extractFirstImageFromHtml(htmlContent);
        return {
          id: `blogger-${item.id || idx}`,
          remoteId: String(item.id || idx),
          title: item.title || 'Blogger Update',
          url: item.url || safeUrl,
          author: item.author?.displayName || 'Blogger Author',
          publishedDate: item.published ? String(item.published).split('T')[0] : new Date().toISOString().split('T')[0],
          publishedRaw: item.published || '',
          labels: Array.isArray(item.labels) ? item.labels : [],
          image: firstImg,
          excerpt: textContent.slice(0, 220) || item.title,
          content: textContent || item.title,
          htmlContent
        };
      });
      return { ok: true, method: 'blogger-api-v3', blogId: cleanId, blogTitle: 'Blogger API v3', posts };
    }
  }

  if (!safeUrl) {
    return { ok: false, status: 400, message: 'Enter a valid public Blogger URL (e.g. https://yourblog.blogspot.com).' };
  }

  const jsonFeedUrl = `${safeUrl}/feeds/posts/default?alt=json&max-results=15`;
  const jsonRes = await fetch(jsonFeedUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; DesiHoodCarsBloggerSync/1.0)',
      'Accept': 'application/json, */*;q=0.8'
    }
  });
  if (jsonRes.ok) {
    const rawText = await jsonRes.text();
    try {
      const parsedJson = JSON.parse(rawText);
      return parseJsonFeedPosts(parsedJson, safeUrl);
    } catch {
      if (/<entry>/i.test(rawText)) {
        return parseAtomXmlPosts(rawText, safeUrl);
      }
    }
  }

  const atomFeedUrl = `${safeUrl}/feeds/posts/default?max-results=15`;
  const atomRes = await fetch(atomFeedUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; DesiHoodCarsBloggerSync/1.0)',
      'Accept': 'application/atom+xml, application/xml, text/xml;q=0.9'
    }
  });
  if (atomRes.ok) {
    const xml = await atomRes.text();
    return parseAtomXmlPosts(xml, safeUrl);
  }

  return {
    ok: false,
    status: atomRes.status || jsonRes.status || 502,
    message: 'Could not read Blogger feed. Make sure the Blogger blog is public and its URL is correct.'
  };
}

async function handlePublish({ config = {}, post = {} }) {
  const title = String(post.title || '').trim();
  const htmlContent = String(post.htmlContent || post.content || '').trim();
  const labels = Array.isArray(post.labels) ? post.labels.filter(Boolean).slice(0, 8) : [];
  if (!title || !htmlContent) {
    return { ok: false, status: 400, message: 'Post title and content are required.' };
  }

  const blogId = String(config.blogId || '').replace(/[^\d]/g, '');
  const oauthToken = String(config.oauthToken || '').trim();
  const webhookUrl = normalizeSafeHttpsUrl(config.webhookUrl || '');
  const mailToBlogger = String(config.mailToBloggerEmail || '').trim();

  // 1. Direct Google Blogger API v3 publish (Blog ID + OAuth2 Bearer Token)
  if (blogId && oauthToken) {
    const apiRes = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(blogId)}/posts/`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${oauthToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        kind: 'blogger#post',
        blog: { id: blogId },
        title,
        content: htmlContent,
        labels
      })
    });
    const data = await apiRes.json().catch(() => ({}));
    if (apiRes.ok && data?.id) {
      return {
        ok: true,
        method: 'blogger-api-v3',
        remoteId: data.id,
        remoteUrl: data.url || '',
        message: 'Published directly to Blogger via API v3.'
      };
    }
    return {
      ok: false,
      status: apiRes.status,
      method: 'blogger-api-v3',
      message: data?.error?.message || `Blogger API v3 returned HTTP ${apiRes.status}. Check Blog ID and OAuth Token.`
    };
  }

  // 2. Webhook bridge (Google Apps Script / Zapier / Make / Pabbly)
  if (webhookUrl) {
    const hookRes = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'desi_hood_auto_post',
        blogId: blogId || '',
        blogUrl: config.blogUrl || '',
        title,
        htmlContent,
        excerpt: post.excerpt || '',
        imageUrl: post.image || '',
        sourceUrl: post.sourceUrl || '',
        labels,
        publishedAt: new Date().toISOString()
      })
    });
    if (hookRes.ok) {
      const hookData = await hookRes.json().catch(() => ({}));
      return {
        ok: true,
        method: 'webhook',
        remoteUrl: hookData.url || config.blogUrl || '',
        message: 'Auto-post sent to connected Blogger Webhook bridge.'
      };
    }
    return {
      ok: false,
      status: hookRes.status,
      method: 'webhook',
      message: `Webhook returned HTTP ${hookRes.status}.`
    };
  }

  // 3. Mail-to-Blogger secret address via Resend relay (if configured in Vercel env)
  if (mailToBlogger && /@blogger\.com$/i.test(mailToBlogger)) {
    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      return {
        ok: false,
        status: 503,
        method: 'mail-to-blogger',
        emailConfigured: false,
        message: 'Mail-to-Blogger auto-send requires RESEND_API_KEY in Vercel env, or connect an OAuth Token / Webhook URL.'
      };
    }
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'Desi Hood Cars AutoPost <onboarding@resend.dev>';
    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [mailToBlogger],
        subject: title,
        html: htmlContent
      })
    });
    if (mailRes.ok) {
      return {
        ok: true,
        method: 'mail-to-blogger',
        remoteUrl: config.blogUrl || '',
        message: `Auto-post emailed to ${mailToBlogger} for Blogger publishing.`
      };
    }
    const errText = await mailRes.text();
    return {
      ok: false,
      status: 502,
      method: 'mail-to-blogger',
      message: `Email relay error: ${errText.slice(0, 120)}`
    };
  }

  return {
    ok: false,
    status: 400,
    message: 'Add a Blogger OAuth Token + Blog ID, a Webhook URL, or a Mail-to-Blogger address to enable automatic pushing.'
  };
}

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const q = req.query || {};
      const result = await handlePull({
        blogUrl: q.blogUrl || '',
        blogId: q.blogId || '',
        apiKey: q.apiKey || ''
      });
      return res.status(result.ok ? 200 : (result.status || 400)).json(result);
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const action = String(body.action || 'pull');
      if (action === 'publish') {
        const result = await handlePublish(body);
        return res.status(result.ok ? 200 : (result.status || 400)).json(result);
      }
      const result = await handlePull(body);
      return res.status(result.ok ? 200 : (result.status || 400)).json(result);
    }

    return res.status(405).json({ ok: false, message: 'Method not allowed' });
  } catch (err) {
    console.error('api/blogger error:', err);
    return res.status(500).json({ ok: false, message: err?.message || 'Blogger integration error.' });
  }
}
