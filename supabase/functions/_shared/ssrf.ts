/**
 * SSRF-safe fetch utilities.
 * Shared by generate-section and generate-slides edge functions.
 */

export const MAX_REDIRECTS = 2;

// RFC1918, loopback, link-local, cloud metadata — matched against resolved IPs (not hostnames)
const PRIVATE_IP_PATTERNS = [
  /^10\.\d+\.\d+\.\d+$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/,
  /^192\.168\.\d+\.\d+$/,
  /^127\.\d+\.\d+\.\d+$/,
  /^169\.254\.\d+\.\d+$/,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^::$/,
  /^fe80:/i,
  /^fc00:/i,
  /^fd[0-9a-f]{2}:/i,
];

const CLOUD_METADATA_IPS = new Set([
  '169.254.169.254', // AWS/GCP/Azure metadata
  '100.100.100.200', // Alibaba Cloud metadata
]);

/** Checks a resolved IP string (IPv4 or IPv6) — NOT a hostname string. */
export function isPrivateIp(ip: string): boolean {
  if (CLOUD_METADATA_IPS.has(ip)) return true;
  for (const pattern of PRIVATE_IP_PATTERNS) {
    if (pattern.test(ip)) return true;
  }
  return false;
}

/** Rejects hostnames that are localhost aliases regardless of DNS. */
export function isBlockedHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  );
}

/**
 * Resolve hostname → IPs and throw if any resolved IP is private or metadata.
 * Re-run on every redirect hop to prevent DNS rebinding.
 */
export async function assertHostnameSafe(hostname: string): Promise<void> {
  if (isBlockedHostname(hostname)) throw new Error(`Blocked hostname: ${hostname}`);
  const results = await Promise.allSettled([
    Deno.resolveDns(hostname, 'A'),
    Deno.resolveDns(hostname, 'AAAA'),
  ]);
  const ips: string[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled') ips.push(...r.value);
  }
  if (ips.length === 0) throw new Error(`DNS resolution returned no records for: ${hostname}`);
  for (const ip of ips) {
    if (isPrivateIp(ip)) throw new Error(`Resolved IP ${ip} is private/metadata`);
  }
}

/**
 * Fetch a URL with SSRF protection:
 * - https-only
 * - DNS-resolve before each fetch hop
 * - Manual redirect handling (max MAX_REDIRECTS hops, re-validated each time)
 * - 200 KB body cap, 8 s timeout
 * - Returns extracted plain text or null on any violation
 */
export async function safeFetch(rawUrl: string, _hops = 0): Promise<string | null> {
  if (_hops > MAX_REDIRECTS) return null;

  let parsed: URL;
  try { parsed = new URL(rawUrl); } catch { return null; }

  // Only https — block http, file, ftp, data, etc.
  if (parsed.protocol !== 'https:') return null;

  // DNS-resolve BEFORE fetch (defeats decimal/octal/IPv6 hostname obfuscation)
  try { await assertHostnameSafe(parsed.hostname); } catch { return null; }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch(parsed.href, {
      signal: controller.signal,
      redirect: 'manual', // never auto-follow; we re-validate each hop
      headers: { 'User-Agent': 'HilyBot/1.0' },
    });

    // Handle redirects manually — DNS-check every hop
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) return null;
      const nextUrl = new URL(location, parsed.href).href;
      clearTimeout(timeoutId);
      return safeFetch(nextUrl, _hops + 1);
    }

    if (!response.ok) return null;

    const contentType = response.headers.get('content-type') ?? '';
    const allowed = ['text/html', 'text/plain', 'application/xhtml+xml', 'application/pdf'];
    if (!allowed.some(t => contentType.includes(t))) return null;

    // 200 KB cap
    const reader = response.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > 200_000) { reader.cancel(); break; }
      chunks.push(value);
    }

    const raw = new TextDecoder().decode(
      chunks.reduce((acc, c) => {
        const out = new Uint8Array(acc.length + c.length);
        out.set(acc);
        out.set(c, acc.length);
        return out;
      }, new Uint8Array(0))
    );

    return raw
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s{3,}/g, ' ')
      .trim()
      .slice(0, 6000);

  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}
