import { readFile } from 'node:fs/promises';
import { z } from 'zod';

export const InputSchema = z.object({
  companies: z.array(z.string().min(1)).min(1).max(1000),
  /** Up to 10 companies per search when `allAtOnce`; one search per company when `oneByOne`. */
  mode: z.enum(['allAtOnce', 'oneByOne']).default('oneByOne'),
  /** short: search cards only. full: visit each profile (slower, higher block risk). */
  depth: z.enum(['short', 'full']).default('short'),
  locations: z.array(z.string().min(1)).optional(),
  /** Fuzzy search text merged into LinkedIn `keywords`. */
  keywords: z.string().optional(),
  /** Extra keywords merged into `keywords` (strict title filter is approximated). */
  currentJobTitles: z.array(z.string().min(1)).optional(),
  maxItems: z.number().int().min(0).default(100),
  /** 1-based results page to open first (resume). */
  startPage: z.number().int().min(1).default(1),
  /** Milliseconds between major actions (jitter added automatically). */
  delayMs: z.number().int().min(0).default(2500),
  /** Optional raw geo facet URNs if you copied them from LinkedIn (advanced). */
  geoUrns: z.array(z.string().min(1)).optional(),
});

export type RunInput = z.infer<typeof InputSchema>;

export async function loadInput(path: string): Promise<RunInput> {
  const raw = await readFile(path, 'utf8');
  const json = JSON.parse(raw) as unknown;
  return InputSchema.parse(json);
}
