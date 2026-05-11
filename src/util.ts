export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function jitter(min = 400, max = 1200): Promise<void> {
  const ms = min + Math.floor(Math.random() * (max - min + 1));
  await sleep(ms);
}

export function normalizeProfileUrl(href: string): string | null {
  try {
    const u = new URL(href, 'https://www.linkedin.com');
    if (!u.hostname.endsWith('linkedin.com')) {
      return null;
    }
    const m = u.pathname.match(/^\/in\/([^/]+)\/?/i);
    if (!m?.[1]) {
      return null;
    }
    const slug = m[1];
    return `https://www.linkedin.com/in/${slug}/`;
  } catch {
    return null;
  }
}

export function capMaxItems(maxItems: number): number {
  if (maxItems === 0) {
    return 2500;
  }
  return Math.min(maxItems, 2500);
}
