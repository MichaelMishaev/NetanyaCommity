import { render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { GoogleAnalytics } from './GoogleAnalytics';

declare const jsdom: { reconfigure(options: { url: string }): void };

const route = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));

const browser = window as Window & { dataLayer?: IArguments[] };
const origin = 'https://hanhaga.netanya.club';

afterEach(() => {
  delete browser.dataLayer;
  document.getElementById('committee-ga4')?.remove();
});

it('loads one tag and sends one clean page view per public route', () => {
  jsdom.reconfigure({ url: origin + '/?email=example%40example.test#private' });
  route.pathname = '/';
  const tree = render(<GoogleAnalytics />, { reactStrictMode: true });
  tree.rerender(<GoogleAnalytics />);
  route.pathname = '/suppliers/synthetic-id';
  tree.rerender(<GoogleAnalytics />);
  route.pathname = '/suppliers/synthetic-id/edit';
  tree.rerender(<GoogleAnalytics />);
  route.pathname = '/admin/login';
  tree.rerender(<GoogleAnalytics />);

  expect(document.querySelectorAll('#committee-ga4')).toHaveLength(1);
  const calls = browser.dataLayer?.map((args) => Array.from(args));
  expect(calls?.filter(([command]) => command === 'config')).toEqual([
    ['config', 'G-KRL1PWNK7Z', expect.objectContaining({ send_page_view: false })],
  ]);
  expect(calls?.filter(([command]) => command === 'event')).toEqual([
    ['event', 'page_view', { page_location: origin + '/', page_referrer: '', page_title: '/', send_to: 'G-KRL1PWNK7Z' }],
    ['event', 'page_view', { page_location: origin + '/suppliers/detail', page_referrer: '', page_title: '/suppliers/detail', send_to: 'G-KRL1PWNK7Z' }],
  ]);
});

it.each([
  ['http://localhost:4310', '/'],
  [origin, '/admin/login'],
  [origin, '/suppliers/new'],
])('does not load the Google tag on %s%s', (host, pathname) => {
  jsdom.reconfigure({ url: host + pathname });
  route.pathname = pathname;
  render(<GoogleAnalytics />);
  expect(browser.dataLayer).toBeUndefined();
  expect(document.getElementById('committee-ga4')).toBeNull();
});
