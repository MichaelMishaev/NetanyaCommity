/** Strings of the public events: the home's section and the list of all of them (D-040). */
export const events = {
  title: 'אירועים',
  allEvents: 'לכל האירועים',
  intro: 'האירועים של שנת הלימודים הנוכחית.',
  upcoming: 'אירועים קרובים',
  past: 'אירועים קודמים',
  noUpcoming: 'אין אירועים קרובים.',
  empty: 'אין אירועים להצגה.',
  emptyText: 'אירועים שיתווספו יופיעו כאן.',
  /** Read before the values that only an icon labels on screen. */
  timeLabel: 'שעה: ',
  placeLabel: 'מקום: ',
  cancelled: 'בוטל',
  changed: 'עודכן',
  /** The back button's name, by destination. */
  backHome: 'בית',
  errorTitle: 'לא הצלחנו לטעון את האירועים',
  meta: {
    list: 'אירועים · ועד ההורים',
  },
} as const;
