#!/usr/bin/env node
import { resolve } from 'node:path';
import { loadInput } from './input.js';
import { run } from './run.js';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let inputPath = 'input.json';
  let outputPath = 'out/profiles.jsonl';

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--input' || a === '-i') {
      inputPath = args[i + 1] ?? inputPath;
      i += 1;
    } else if (a === '--output' || a === '-o') {
      outputPath = args[i + 1] ?? outputPath;
      i += 1;
    } else if (a === '--help' || a === '-h') {
      printHelp();
      process.exit(0);
    }
  }

  const input = await loadInput(resolve(inputPath));
  const out = resolve(outputPath);
  console.log('Starting run with:', {
    companies: input.companies.length,
    mode: input.mode,
    depth: input.depth,
    maxItems: input.maxItems === 0 ? 2500 : Math.min(input.maxItems, 2500),
    startPage: input.startPage,
    output: out,
  });
  await run(input, out);
  console.log('Done. Wrote JSONL to', out);
}

function printHelp(): void {
  console.log(`
linkedin-company-employees — self-hosted OSS (Playwright)

Usage:
  node dist/cli.js --input input.json --output out/profiles.jsonl

Environment:
  USER_DATA_DIR   Persistent Chromium profile (default: ./.linkedin-profile)
  HEADLESS        Set to "false" for visible browser (recommended for first login)
  PROXY_SERVER    Optional proxy, e.g. http://127.0.0.1:8888

First-time login:
  1. HEADLESS=false npm start -- --input input.example.json --output out/sample.jsonl
  2. Log into LinkedIn in the opened window; wait until search results appear or run completes.
  3. Subsequent runs can use HEADLESS=true (still subject to LinkedIn bot checks).

Resume:
  Use startPage in input.json (1-based). Best with a single company (or single batch) per run.
`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
