/** The id of an event's row on the events page: a shared link ends with it. */
export const eventAnchor = (id: string) => `event-${id}`;

/** The link to one event: the events page, scrolled to and focused on its row. */
export function eventUrl(origin: string, id: string): string {
  return new URL(`/events#${eventAnchor(id)}`, origin).href;
}
