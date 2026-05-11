import { appendFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { chromium, type BrowserContext } from 'playwright';
import { config as loadEnv } from 'dotenv';
import { resolveManyCompanyIds, resolveCompanyNumericId } from './company.js';
import type { RunInput } from './input.js';
import { buildPeopleSearchUrl, goToNextSearchPage, scrapeSearchPage, type SearchHit } from './search.js';
import { scrapeProfilePage } from './profile.js';
import { capMaxItems, jitter, sleep } from './util.js';

loadEnv();

export type OutputRecord = SearchHit & {
  _meta?: {
    pagination?: { pageNumber: number };
    companyIds?: string[];
    mode?: RunInput['mode'];
    depth?: RunInput['depth'];
  };
  profile?: Awaited<ReturnType<typeof scrapeProfilePage>>;
};

function chunks<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

async function appendJsonl(filePath: string, obj: unknown): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const line = `${JSON.stringify(obj)}\n`;
  await appendFile(filePath, line, 'utf8');
}

function logPage(companyIds: string[], pageNumber: number, found: number): void {
  console.log(`Scraped page ${pageNumber}. Found ${found} profiles. facetCurrentCompany=${JSON.stringify(companyIds)}`);
}

async function scrapeOneSearchSession(opts: {
  context: BrowserContext;
  input: RunInput;
  companyIds: string[];
  outputPath: string;
  /** Only the first session in a multi-session run uses startPage > 1 from input. */
  useStartPageFromInput: boolean;
  globalSeen: Set<string>;
}): Promise<void> {
  const { context, input, companyIds, outputPath, useStartPageFromInput, globalSeen } = opts;
  const page = await context.newPage();
  const maxItems = capMaxItems(input.maxItems);
  let pageNumber = useStartPageFromInput ? input.startPage : 1;
  let collected = 0;

  const firstUrl = buildPeopleSearchUrl({
    companyIds,
    keywords: input.keywords,
    currentJobTitles: input.currentJobTitles,
    locations: input.locations,
    page: pageNumber,
    geoUrns: input.geoUrns,
  });

  await page.goto(firstUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await jitter(input.delayMs, input.delayMs + 1200);

  while (collected < maxItems) {
    const hits = await scrapeSearchPage(page);
    const fresh = hits.filter((h) => !globalSeen.has(h.linkedinUrl));
    logPage(companyIds, pageNumber, fresh.length);

    for (const hit of fresh) {
      if (collected >= maxItems) {
        break;
      }
      globalSeen.add(hit.linkedinUrl);
      const base: OutputRecord = {
        ...hit,
        _meta: {
          pagination: { pageNumber },
          companyIds: [...companyIds],
          mode: input.mode,
          depth: input.depth,
        },
      };

      if (input.depth === 'full') {
        const profilePage = await context.newPage();
        try {
          const profile = await scrapeProfilePage(profilePage, hit.linkedinUrl);
          base.profile = profile;
          await jitter(input.delayMs, input.delayMs + 2000);
        } catch (e) {
          console.warn(`Profile scrape failed for ${hit.linkedinUrl}:`, (e as Error).message);
        } finally {
          await profilePage.close().catch(() => {});
        }
      }

      await appendJsonl(outputPath, base);
      collected += 1;
    }

    if (collected >= maxItems) {
      break;
    }

    const advanced = await goToNextSearchPage(page);
    if (!advanced) {
      break;
    }
    pageNumber += 1;
    if (pageNumber > 100) {
      console.warn('Stopping after 100 pages as a safety limit.');
      break;
    }
    await sleep(400);
  }

  await page.close();
}

export async function run(input: RunInput, outputPath: string): Promise<void> {
  const userDataDir = resolve(process.env.USER_DATA_DIR || '.linkedin-profile');
  const headless = process.env.HEADLESS !== 'false';

  const context = await chromium.launchPersistentContext(userDataDir, {
    headless,
    args: ['--disable-blink-features=AutomationControlled'],
    proxy: process.env.PROXY_SERVER ? { server: process.env.PROXY_SERVER } : undefined,
  });

  const globalSeen = new Set<string>();
  const out = resolve(outputPath);

  try {
    if (input.mode === 'oneByOne') {
      let idx = 0;
      for (const company of input.companies) {
        const page = await context.newPage();
        const id = await resolveCompanyNumericId(page, company);
        await page.close();
        await scrapeOneSearchSession({
          context,
          input,
          companyIds: [id],
          outputPath: out,
          useStartPageFromInput: idx === 0,
          globalSeen,
        });
        idx += 1;
      }
      return;
    }

    const batches = chunks(input.companies, 10);
    let batchIndex = 0;
    for (const batch of batches) {
      const page = await context.newPage();
      const ids = await resolveManyCompanyIds(page, batch);
      await page.close();
      await scrapeOneSearchSession({
        context,
        input,
        companyIds: ids,
        outputPath: out,
        useStartPageFromInput: batchIndex === 0,
        globalSeen,
      });
      batchIndex += 1;
    }
  } finally {
    await context.close();
  }
}
