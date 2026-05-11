import type { Page } from 'playwright';
import { jitter, sleep } from './util.js';

export type FullProfile = {
  linkedinUrl: string;
  headline: string | null;
  about: string | null;
  experience: string[];
  education: string[];
  skills: string[];
};

/**
 * Best-effort public-profile scrape. LinkedIn DOM changes often; fields may be partial.
 */
export async function scrapeProfilePage(page: Page, profileUrl: string): Promise<FullProfile> {
  await page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await jitter(1500, 3000);
  const data = await page.evaluate(() => {
    const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() || null;
    const headline =
      text(document.querySelector('div.text-body-medium.break-words')) ||
      text(document.querySelector('[data-generated-suggestion-target]')) ||
      text(document.querySelector('h1')?.nextElementSibling || null);

    let about: string | null = null;
    const aboutSection = Array.from(document.querySelectorAll('section')).find((s) => {
      const h = s.querySelector('h2, h3');
      return h?.textContent?.toLowerCase().includes('about');
    });
    if (aboutSection) {
      about = text(aboutSection.querySelector('div.display-flex span[aria-hidden="true"]')) || text(aboutSection);
    }

    const sectionTexts = (title: string): string[] => {
      const sec = Array.from(document.querySelectorAll('section')).find((s) => {
        const h = s.querySelector('h2, h3');
        return h?.textContent?.toLowerCase().includes(title.toLowerCase());
      });
      if (!sec) {
        return [];
      }
      return Array.from(sec.querySelectorAll('li'))
        .map((li) => text(li))
        .filter((t): t is string => Boolean(t && t.length > 5));
    };

    const experience = sectionTexts('experience');
    const education = sectionTexts('education');
    const skills = sectionTexts('skills');

    return { headline, about, experience, education, skills };
  });

  await sleep(400);
  return {
    linkedinUrl: profileUrl,
    headline: data.headline,
    about: data.about,
    experience: data.experience.slice(0, 40),
    education: data.education.slice(0, 20),
    skills: data.skills.slice(0, 50),
  };
}
