import crypto from 'node:crypto';

interface VercelReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelRes {
  status(code: number): VercelRes;
  json(data: unknown): void;
}

function verifySession(token: string, secret: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const bufA = Buffer.from(sig);
  const bufB = Buffer.from(expected);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number };
    return typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const secret = process.env.SESSION_SECRET || '';
  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!secret || !token || !verifySession(token, secret)) {
    res.status(401).json({ ok: false, error: 'Unauthorized session. Please sign in again.' });
    return;
  }

  const licenseApiUrl = (process.env.LICENSE_API_URL || '').replace(/\/$/, '');
  const licenseAdminToken = process.env.ADMIN_API_TOKEN || '';
  if (!licenseApiUrl || !licenseAdminToken) {
    res.status(503).json({
      ok: false,
      notConfigured: true,
      error: 'License API is not connected yet. Set LICENSE_API_URL and ADMIN_API_TOKEN in Vercel Environment Variables after deploying license-api.',
    });
    return;
  }

  const path = String(req.query.path || '/v1/admin/overview');
  if (!path.startsWith('/v1/admin/')) {
    res.status(400).json({ ok: false, error: 'Invalid API path.' });
    return;
  }

  try {
    const upstream = await fetch(`${licenseApiUrl}${path}`, {
      method: req.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${licenseAdminToken}`,
      },
      body:
        req.method && ['POST', 'PUT', 'PATCH'].includes(req.method) && req.body
          ? typeof req.body === 'string'
            ? req.body
            : JSON.stringify(req.body)
          : undefined,
    });
    const data = await upstream.json().catch(() => ({ ok: false, error: 'Bad upstream response' }));
    res.status(upstream.status).json(data);
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach license-api.',
    });
  }
}
