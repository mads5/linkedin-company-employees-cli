import type { Page } from 'playwright';
import { jitter } from './util.js';

const COMPANY_PATH = /linkedin\.com\/company\/([^/?#]+)/i;

export function parseCompanySlugOrId(input: string): { kind: 'id'; id: string } | { kind: 'slug'; slug: string } {
  const trimmed = input.trim();
  if (/^\d+$/.test(trimmed)) {
    return { kind: 'id', id: trimmed };
  }
  const m = trimmed.match(COMPANY_PATH);
  if (m?.[1]) {
    return { kind: 'slug', slug: decodeURIComponent(m[1]) };
  }
  const slug = trimmed.replace(/^\/+|\/+$/g, '').replace(/^company\//i, '');
  if (!slug) {
    throw new Error(`Invalid company value: ${input}`);
  }
  return { kind: 'slug', slug };
}

export function companyPageUrl(slug: string): string {
  const s = slug.replace(/\/+$/, '');
  return `https://www.linkedin.com/company/${encodeURIComponent(s)}/`;
}

/**
 * Load the company page and try to read a numeric company id for facet filters.
 */
export async function resolveCompanyNumericId(page: Page, input: string): Promise<string> {
  const parsed = parseCompanySlugOrId(input);
  if (parsed.kind === 'id') {
    return parsed.id;
  }
  const url = companyPageUrl(parsed.slug);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await jitter(800, 1800);
  const html = await page.content();
  const patterns: RegExp[] = [
    /"objectUrn":"urn:li:company:(\d+)"/,
    /urn:li:fsd_company:(\d+)/,
    /"dashEntityUrn":"urn:li:fsd_company:(\d+)"/,
    /"trackingId":"[^"]*company:(\d+)/,
    /\/company\/(\d{6,})\/?"/,
  ];
  for (const p of patterns) {
    const m = html.match(p);
    if (m?.[1]) {
      return m[1];
    }
  }
  throw new Error(
    `Could not resolve numeric company id for "${input}". Open the company URL in a browser while logged in and confirm it loads.`,
  );
}

export async function resolveManyCompanyIds(
  page: Page,
  inputs: string[],
): Promise<string[]> {
  const ids: string[] = [];
  for (const c of inputs) {
    ids.push(await resolveCompanyNumericId(page, c));
  }
  return ids;
}
