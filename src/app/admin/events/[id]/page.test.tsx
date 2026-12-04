import { render, screen, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeetingDetail } from '@/server/admin/protocols/service';
import AdminEventPage from './page';

// The event's "פרוטוקול" section (D-039). Synthetic data only.
const { requireAdmin, getAdminEvent, getMeeting, eventForm } = vi.hoisted(() => ({
  eventForm: vi.fn<(props: Record<string, unknown>) => null>(() => null),
  requireAdmin: vi.fn(),
  getAdminEvent: vi.fn(),
  getMeeting: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/events',
  useRouter: () => ({}),
  notFound: (): never => {
    throw new Error('NOT_FOUND');
  },
}));
vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
vi.mock('@/server/admin/guard', () => ({ requireAdmin }));
vi.mock('@/server/municipality', () => ({ resolveMunicipality: async () => ({ id: 'city' }) }));
vi.mock('@/server/admin/changes', () => ({
  currentYear: async () => ({ id: 'year', startsOn: '2098-09-01', endsOn: '2099-08-31' }),
}));
vi.mock('@/server/admin/events/service', () => ({ getAdminEvent }));
vi.mock('@/server/admin/events/actions', () => ({ cancelEventAction: async () => {} }));
vi.mock('@/server/admin/protocols/service', () => ({ getMeeting }));
vi.mock('@/components/admin/EventForm', () => ({ EventForm: eventForm }));

beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('IntersectionObserver', Observer);
  vi.stubGlobal('ResizeObserver', Observer);
});

const ID = '77000000-0000-4000-8000-000000000051';
const NONE = 'טרם נכתב פרוטוקול';
const MISSING = 'חסר פרוטוקול';
const HIDDEN = 'לא גלוי';
const VISIBLE = 'גלוי לכולם';
const ARCHIVED = 'בארכיון';
const UPLOAD = 'העלאת פרוטוקול';
const EDIT = 'עריכת פרוטוקול';

type Protocol = NonNullable<MeetingDetail['protocol']>;
const written = (values: Partial<Protocol> = {}): Protocol => ({
  id: 'p1',
  visible: false,
  archived: false,
  version: 1,
  hasFile: false,
  ...values,
});

async function renderPage(meeting: Partial<MeetingDetail> = {}) {
  const cancelled = meeting.cancelled ?? false;
  getAdminEvent.mockResolvedValue({
    id: ID,
    title: 'אירוע לבדיקה',
    date: '2099-01-05',
    startTime: '18:00',
    place: null,
    description: null,
    status: cancelled ? 'cancelled' : 'scheduled',
    past: meeting.past ?? false,
  });
  getMeeting.mockResolvedValue({
    eventId: ID,
    title: 'אירוע לבדיקה',
    yearLabel: 'שנה לבדיקה',
    date: '2099-01-05',
    startTime: '18:00',
    past: false,
    cancelled: false,
    protocol: null,
    missing: false,
    body: null,
    file: null,
    ...meeting,
  } satisfies MeetingDetail);
  return render(await AdminEventPage({ params: Promise.resolve({ id: ID }) }));
}

function section(): HTMLElement {
  const found = screen.getByRole('heading', { name: 'פרוטוקול' }).closest('section');
  if (!found) throw new Error('The protocol heading is in no section');
  return found;
}

beforeEach(() => {
  requireAdmin.mockReset().mockResolvedValue(undefined);
  getAdminEvent.mockReset();
  getMeeting.mockReset();
  eventForm.mockClear();
});

describe('the admin event page', () => {
  it("gives the form the event's own values in the one date-and-time field, and no lists to choose from", async () => {
    await renderPage();
    const props = eventForm.mock.calls[0]?.[0];
    expect(props?.editing).toEqual({
      id: ID,
      values: { title: 'אירוע לבדיקה', startsAt: '2099-01-05T18:00', place: '', description: '' },
    });
    expect(props?.year).toEqual({ startsOn: '2098-09-01', endsOn: '2099-08-31' });
    expect(props).not.toHaveProperty('types');
    expect(props).not.toHaveProperty('schools');
  });
});

describe("the admin event page's protocol section", () => {
  it.each<[string, Partial<MeetingDetail>, string, string[], string]>([
    ['no protocol, not past', {}, NONE, [MISSING, HIDDEN, VISIBLE, ARCHIVED], UPLOAD],
    ['a missing one', { past: true, missing: true }, MISSING, [HIDDEN, VISIBLE, ARCHIVED], UPLOAD],
    ['a hidden one', { past: true, protocol: written() }, HIDDEN, [NONE, MISSING, VISIBLE, ARCHIVED], EDIT],
    ['a visible one', { protocol: written({ visible: true }) }, VISIBLE, [NONE, MISSING, HIDDEN, ARCHIVED], EDIT],
    // Kept visible in the record, but the public does not see it: the page must not say it does.
    [
      'an archived one',
      { past: true, missing: true, protocol: written({ visible: true, archived: true }) },
      ARCHIVED,
      [NONE, VISIBLE],
      EDIT,
    ],
    ['a cancelled event with one', { cancelled: true, protocol: written({ visible: true }) }, VISIBLE, [MISSING], EDIT],
  ])('with %s: says its state and links to it', async (_case, meeting, said, unsaid, linkText) => {
    await renderPage(meeting);
    const area = section();
    expect(area.textContent).toContain(said);
    for (const text of unsaid) expect(area.textContent).not.toContain(text);
    const link = within(area).getByRole('link', { name: linkText });
    expect(link.getAttribute('href')).toBe(`/admin/protocols/${ID}`);
    expect(screen.queryByRole('link', { name: linkText === UPLOAD ? EDIT : UPLOAD })).toBeNull();
  });

  it('offers no way to upload one for a cancelled event without it', async () => {
    const { container } = await renderPage({ cancelled: true });
    expect(screen.queryByRole('link', { name: UPLOAD })).toBeNull();
    expect(screen.queryByRole('link', { name: EDIT })).toBeNull();
    expect(container.querySelector('a[href^="/admin/protocols/"]')).toBeNull();
  });

  it("reads it within the server's municipality", async () => {
    await renderPage();
    expect(getMeeting).toHaveBeenCalledWith(expect.anything(), 'city', ID, expect.any(Date));
  });

  it('reads nothing without an admin session', async () => {
    const refusal = new Error('redirect to the login');
    requireAdmin.mockRejectedValue(refusal);
    await expect(AdminEventPage({ params: Promise.resolve({ id: ID }) })).rejects.toBe(refusal);
    expect(getAdminEvent).not.toHaveBeenCalled();
    expect(getMeeting).not.toHaveBeenCalled();
  });
});
