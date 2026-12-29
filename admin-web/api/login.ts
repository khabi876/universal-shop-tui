import crypto from 'node:crypto';

interface VercelReq {
  method?: string;
  body?: unknown;
}

interface VercelRes {
  status(code: number): VercelRes;
  json(data: unknown): void;
  setHeader(name: string, value: string): void;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSession(username: string, secret: string): string {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ u: username, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export default function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const expectedUser = process.env.ADMIN_USERNAME || '';
  const expectedPass = process.env.ADMIN_PASSWORD || '';
  const sessionSecret = process.env.SESSION_SECRET || '';

  if (!expectedUser || !expectedPass || !sessionSecret) {
    res.status(500).json({ ok: false, error: 'Server auth environment variables are not configured.' });
    return;
  }

  const raw = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const body = raw as { username?: string; password?: string };
  const username = String(body.username || '').trim();
  const password = String(body.password || '');

  if (!safeEqual(username, expectedUser) || !safeEqual(password, expectedPass)) {
    res.status(401).json({ ok: false, error: 'Invalid username or password.' });
    return;
  }

  const token = signSession(username, sessionSecret);
  res.status(200).json({ ok: true, token, username });
}
