export const DEFAULT_LICENSE_API_URL =
  import.meta.env.VITE_LICENSE_API_URL ||
  'https://universal-shop-license-api.malikkhubaib702.workers.dev';

export interface LicenseEntitlement {
  terminal_id: string;
  shop_id: string;
  shop_name: string;
  enabled_modules: string[];
  permissions: string[];
  issued_at: string;
  offline_grace_until: string;
  license_expires_at: string | null;
  status: string;
}

interface LicenseApiResponse {
  ok: boolean;
  error?: string;
  status?: string;
  entitlement?: LicenseEntitlement;
}

export function isOfflineGraceValid(ent: LicenseEntitlement): boolean {
  if (ent.status !== 'active') return false;
  const until = new Date(ent.offline_grace_until).getTime();
  return Number.isFinite(until) && until > Date.now();
}

export async function activateTerminalOnline(
  activationKey: string,
  terminalName: string,
  apiUrl = DEFAULT_LICENSE_API_URL,
): Promise<LicenseEntitlement> {
  const base = apiUrl.replace(/\/$/, '');
  const res = await fetch(`${base}/v1/activate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      activation_key: activationKey.trim().toUpperCase(),
      terminal_name: terminalName.trim() || 'Windows Desktop PC',
      machine_fingerprint: navigator.userAgent.slice(0, 80),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as LicenseApiResponse;
  if (!res.ok || !data.ok || !data.entitlement) {
    throw new Error(data.error || 'Activation rejected by central license server.');
  }
  return data.entitlement;
}

export async function verifyTerminalOnline(
  terminalId: string,
  apiUrl = DEFAULT_LICENSE_API_URL,
): Promise<
  | { ok: true; entitlement: LicenseEntitlement }
  | { ok: false; revoked: boolean; error: string }
> {
  try {
    const base = apiUrl.replace(/\/$/, '');
    const res = await fetch(`${base}/v1/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ terminal_id: terminalId }),
    });
    const data = (await res.json().catch(() => ({}))) as LicenseApiResponse;
    if (!res.ok || !data.ok || !data.entitlement) {
      return {
        ok: false,
        revoked: res.status === 403 || data.status === 'revoked' || data.status === 'unknown',
        error: data.error || 'Terminal verification denied.',
      };
    }
    return { ok: true, entitlement: data.entitlement };
  } catch {
    return {
      ok: false,
      revoked: false,
      error: 'Unable to reach licensing server (offline).',
    };
  }
}
