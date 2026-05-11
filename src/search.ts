import type { Page } from 'playwright';
import { jitter, normalizeProfileUrl, sleep } from './util.js';

export type SearchHit = {
  linkedinUrl: string;
  fullName: string | null;
  headline: string | null;
  location: string | null;
};

function buildKeywords(parts: (string | undefined)[]): string {
  return parts
    .filter(Boolean)
    .map((s) => String(s).trim())
    .filter(Boolean)
    .join(' ')
    .trim();
}

export function buildPeopleSearchUrl(opts: {
  companyIds: string[];
  keywords?: string;
  currentJobTitles?: string[];
  locations?: string[];
  page: number;
  geoUrns?: string[];
}): string {
  const params = new URLSearchParams();
  params.set('origin', 'FACETED_SEARCH');
  params.set('facetCurrentCompany', JSON.stringify(opts.companyIds));
  const kw = buildKeywords([
    opts.keywords,
    opts.currentJobTitles?.join(' '),
    opts.locations?.join(' '),
  ]);
  if (kw) {
    params.set('keywords', kw);
  }
  if (opts.geoUrns?.length) {
    params.set('facetGeoRegion', JSON.stringify(opts.geoUrns));
  }
  params.set('page', String(Math.max(1, opts.page)));
  return `https://www.linkedin.com/search/results/people/?${params.toString()}`;
}

/**
 * Extract people cards from the current search results page.
 */
export async function scrapeSearchPage(page: Page): Promise<SearchHit[]> {
  await sleep(500);
  const hits = await page.evaluate(() => {
    const out: Array<{
      href: string | null;
      fullName: string | null;
      headline: string | null;
      location: string | null;
    }> = [];
    const seen = new Set<string>();
    const anchors = Array.from(document.querySelectorAll('a[href*="/in/"]')) as HTMLAnchorElement[];
    for (const a of anchors) {
      const href = a.href || a.getAttribute('href');
      if (!href || !href.includes('/in/')) {
        continue;
      }
      const card =
        a.closest('[data-chameleon-result-urn]') ||
        a.closest('li') ||
        a.closest('div');
      let name: string | null = null;
      let headline: string | null = null;
      let location: string | null = null;
      if (card) {
        const spans = Array.from(card.querySelectorAll('span')).map((s) => s.textContent?.trim() || '');
        const nonEmpty = spans.filter((t) => t.length > 1);
        name = nonEmpty[0] || a.textContent?.trim() || null;
        headline = nonEmpty[1] || null;
        location = nonEmpty.find((t, i) => i > 1 && /,/.test(t)) || nonEmpty[2] || null;
      } else {
        name = a.textContent?.trim() || null;
      }
      const key = href.split('?')[0];
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      out.push({ href, fullName: name, headline, location });
    }
    return out;
  });

  const normalized: SearchHit[] = [];
  for (const h of hits) {
    const url = h.href ? normalizeProfileUrl(h.href) : null;
    if (!url) {
      continue;
    }
    normalized.push({
      linkedinUrl: url,
      fullName: h.fullName,
      headline: h.headline,
      location: h.location,
    });
  }
  return normalized;
}

export async function goToNextSearchPage(page: Page): Promise<boolean> {
  const next = page.locator('button.artdeco-pagination__button--next').first();
  if (!(await next.isVisible().catch(() => false))) {
    return false;
  }
  const disabled = await next.getAttribute('disabled');
  if (disabled !== null) {
    return false;
  }
  await next.click();
  await page.waitForLoadState('domcontentloaded').catch(() => {});
  await jitter(1200, 2200);
  return true;
}
