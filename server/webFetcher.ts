import dns from 'node:dns/promises';
import net from 'node:net';
import type { WebPageDigest } from '../src/types.ts';

const MAX_FETCH_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_EXTRACTED_CHARS = 24_000;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
  if (normalized.startsWith('fe80:') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // link-local
  }
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) return isPrivateIpv4(mapped);
  }
  return false;
}

function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isPrivateIpv4(ip);
  if (family === 6) return isPrivateIpv6(ip);
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// public URLs are allowed.');
  }

  const rawHostname = parsed.hostname.toLowerCase();
  const hostname =
    rawHostname.startsWith('[') && rawHostname.endsWith(']')
      ? rawHostname.slice(1, -1)
      : rawHostname;
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Local and internal addresses cannot be fetched.');
  }

  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new Error('Private or loopback IP addresses cannot be fetched.');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records.length) {
    throw new Error(`Could not resolve domain: ${hostname}`);
  }
  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new Error('URL resolves to a restricted network address.');
    }
  }
  return parsed;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function extractReadableFromHtml(html: string, fallbackTitle: string): { title: string; text: string } {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : fallbackTitle;

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|tr|br|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const lines = decodeHtmlEntities(cleaned)
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0);

  return {
    title: title || fallbackTitle,
    text: lines.join('\n'),
  };
}

async function readBodyWithLimit(res: Response, limitBytes: number): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limitBytes) {
      chunks.push(value.subarray(0, value.byteLength - (total - limitBytes)));
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks).toString('utf-8');
}

export async function fetchPublicWebPage(rawUrl: string): Promise<WebPageDigest> {
  let currentUrl = await assertSafePublicUrl(rawUrl);
  let res: Response | null = null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'SV-AI-WebResearch/1.0 (+https://sv-ai.local)',
          Accept: 'text/html,text/plain,application/json;q=0.9,*/*;q=0.5',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      await res.body?.cancel().catch(() => {});
      if (!location) throw new Error('Redirect response missing location header.');
      if (hop === MAX_REDIRECTS) throw new Error('Too many redirects while fetching URL.');
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await assertSafePublicUrl(nextUrl);
      continue;
    }
    break;
  }

  if (!res || !res.ok) {
    throw new Error(`Could not fetch page (HTTP ${res?.status ?? 'error'}).`);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (
    !contentType.includes('text/html') &&
    !contentType.includes('text/plain') &&
    !contentType.includes('application/json') &&
    !contentType.includes('application/xml') &&
    !contentType.includes('text/markdown')
  ) {
    throw new Error(`Unsupported web content type: ${contentType || 'binary'}`);
  }

  const rawBody = await readBodyWithLimit(res, MAX_FETCH_BYTES);
  const extracted = contentType.includes('text/html')
    ? extractReadableFromHtml(rawBody, currentUrl.hostname)
    : { title: currentUrl.hostname, text: rawBody.trim() };

  if (!extracted.text) {
    throw new Error('The page returned no readable text content.');
  }

  const truncated = extracted.text.length > MAX_EXTRACTED_CHARS;
  const finalText = truncated ? extracted.text.slice(0, MAX_EXTRACTED_CHARS) : extracted.text;
  const excerpt = finalText.replace(/\s+/g, ' ').slice(0, 220);

  return {
    url: currentUrl.toString(),
    title: extracted.title.slice(0, 140),
    excerpt,
    text: finalText,
    fetchedAt: new Date().toISOString(),
    truncated,
  };
}
