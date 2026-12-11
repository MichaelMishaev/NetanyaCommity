import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PageShell } from './PageShell';

// The shell reads the current address; outside Next's router there is none, so it is given here.
const route = vi.hoisted(() => ({ pathname: '/suppliers/new' }));
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));

// jsdom has no IntersectionObserver; the bars only need one to exist.
class NoopObserver {
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  route.pathname = '/suppliers/new';
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  return () => vi.unstubAllGlobals();
});

function shell(back?: { href: string; label: string }) {
  return render(
    <PageShell back={back}>
      <h1>כותרת לדוגמה</h1>
    </PageShell>,
  );
}

describe('PageShell', () => {
  it('without `back`: the top bar holds only the logo link, as before', () => {
    const { container } = shell();
    const header = container.querySelector('header');
    expect(header).not.toBeNull();
    const links = within(header as HTMLElement).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute('aria-label')).toBe('ועד ההורים העירוני נתניה, לדף הבית');
  });

  it('with `back`: a back link named by its label comes first, at the inline start, then the logo', () => {
    const { container } = shell({ href: '/suppliers', label: 'ספקים' });
    const header = container.querySelector('header');
    const links = within(header as HTMLElement).getAllByRole('link');
    expect(links).toHaveLength(2);

    const [back, logo] = links;
    expect(back?.getAttribute('href')).toBe('/suppliers');
    expect(within(header as HTMLElement).getByRole('link', { name: 'ספקים' })).toBe(back);
    // The same round glass control as the logo button.
    for (const token of ['glass', 'size-11', 'rounded-full']) expect(back?.classList).toContain(token);
    // Its chevron points to the inline start: right in RTL.
    expect(back?.querySelector('svg path')?.getAttribute('d')).toBe('m9 18 6-6-6-6');
    expect(logo?.getAttribute('aria-label')).toBe('ועד ההורים העירוני נתניה, לדף הבית');
  });

  it('on the home, a "⋯" button in the top bar opens a menu with the way to the admin sign-in', async () => {
    route.pathname = '/';
    const { container } = shell();
    const header = container.querySelector('header') as HTMLElement;
    fireEvent.click(within(header).getByRole('button', { name: 'עוד באתר' }));
    // The menu is portalled to the body, outside the header.
    const entry = await screen.findByRole('menuitem', { name: /כניסת מנהל/ });
    expect(entry.getAttribute('href')).toBe('/admin');
  });

  it('has no "⋯" button away from the home', () => {
    const { container } = shell();
    expect(within(container).queryByRole('button', { name: 'עוד באתר' })).toBeNull();
  });

  it('makes the page column at least the screen tall and lets main fill it, so the tab bar rests at the bottom', () => {
    const { container } = shell();
    const top = container.querySelector('#top');
    for (const token of ['flex', 'flex-col', 'min-h-svh']) expect(top?.classList).toContain(token);
    expect(container.querySelector('main#main')?.classList).toContain('flex-1');
  });

  it('the footer lists the three destinations and marks the supplier tab on vendor pages', () => {
    const { container } = shell();
    const nav = within(container).getByRole('navigation', { name: 'ניווט ראשי' });
    const tabs = within(nav).getAllByRole('link');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['בית', 'ספקים', 'תקנון']);
    expect(tabs.map((tab) => tab.getAttribute('href'))).toEqual(['/', '/suppliers', '/bylaws']);
    expect(tabs.map((tab) => tab.getAttribute('aria-current'))).toEqual([null, 'page', null]);
  });

  it('on the home, בית is the current location and its tab goes to the top of the page', () => {
    route.pathname = '/';
    const { container } = shell();
    const nav = within(container).getByRole('navigation', { name: 'ניווט ראשי' });
    const tabs = within(nav).getAllByRole('link');
    expect(tabs.map((tab) => tab.getAttribute('href'))).toEqual(['#top', '/suppliers', '/bylaws']);
    expect(tabs.map((tab) => tab.getAttribute('aria-current'))).toEqual(['location', null, null]);
  });
});
