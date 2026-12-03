import { describe, expect, it } from 'vitest';
import { common } from '@/locales/he/common';
import { escapeHtml, OFFLINE_LOGO, offlinePageHtml } from './offline-page';

describe('offlinePageHtml', () => {
  const html = offlinePageHtml();

  it('is a Hebrew, right-to-left document with its own title', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<html lang="he" dir="rtl">');
    expect(html).toContain(`<title>${common.offline.pageTitle}</title>`);
  });

  it('says what happened and how to go on, in the locale file’s words', () => {
    expect(html).toContain(`<h1>${common.offline.title}</h1>`);
    expect(html).toContain(common.offline.text);
    // A link to the same address: it retries without any script.
    expect(html).toContain(`<a href="">${common.states.retry}</a>`);
    expect(html).toContain('addEventListener("online"');
  });

  it('shows the logo the service worker keeps, with a name', () => {
    expect(html).toContain(`<img src="${OFFLINE_LOGO}" alt="${common.offline.logoAlt}"`);
  });

  it('needs nothing from the network but the logo: no stylesheet, script file, font or other address', () => {
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toContain('/_next/');
    expect(html).not.toMatch(/<link\b/);
    expect(html).not.toMatch(/<script\s+src/);
    expect(html.match(/src="([^"]*)"/g)).toEqual([`src="${OFFLINE_LOGO}"`]);
  });
});

describe('escapeHtml', () => {
  it('escapes the five characters that matter in text and attributes', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe('&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });

  it('leaves Hebrew and Hebrew punctuation alone', () => {
    expect(escapeHtml('יו״ר הוועד · ספקים׳')).toBe('יו״ר הוועד · ספקים׳');
  });
});
