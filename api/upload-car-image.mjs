// Vercel Function: Upload car photo to Supabase Storage (creates 'car-images' bucket if service role is present)

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method not allowed' });
  }

  try {
    const supabaseUrl = process.env.SUPABASE_URL || 'https://rktpglykpwxydaqrurom.supabase.co';
    const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!serviceKey) {
      return res.status(503).json({
        ok: false,
        configured: false,
        message: 'SUPABASE_SERVICE_ROLE_KEY not configured on server.'
      });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const dataUri = String(body.dataUri || '').trim();
    const dealerId = String(body.dealerId || 'dealer').replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = String(body.fileName || 'car-photo').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 40);

    const match = dataUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      return res.status(400).json({ ok: false, message: 'Invalid image payload.' });
    }

    const contentType = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
    const bucket = 'car-images';
    const hdrs = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`
    };

    // Ensure bucket exists
    await fetch(`${supabaseUrl}/storage/v1/bucket`, {
      method: 'POST',
      headers: { ...hdrs, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: bucket, name: bucket, public: true })
    }).catch(() => {});

    const objectPath = `${dealerId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${fileName}.${ext}`;
    const uploadRes = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${objectPath}`, {
      method: 'POST',
      headers: {
        ...hdrs,
        'Content-Type': contentType,
        'x-upsert': 'true'
      },
      body: buffer
    });

    if (!uploadRes.ok) {
      const errText = await uploadRes.text().catch(() => '');
      return res.status(uploadRes.status).json({ ok: false, message: errText || 'Storage upload failed.' });
    }

    const publicUrl = `${supabaseUrl}/storage/v1/object/public/${bucket}/${objectPath}`;
    return res.status(200).json({ ok: true, publicUrl });
  } catch (err) {
    return res.status(500).json({ ok: false, message: err?.message || 'Image upload server error.' });
  }
}
