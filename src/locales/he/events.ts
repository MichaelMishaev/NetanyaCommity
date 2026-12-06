/** Strings of the public events: the home's section and the list of all of them (D-040). */
export const events = {
  title: 'אירועים',
  allEvents: 'לכל האירועים',
  intro: 'האירועים של שנת הלימודים הנוכחית.',
  upcoming: 'אירועים קרובים',
  past: 'אירועים קודמים',
  noUpcoming: 'אין אירועים קרובים.',
  /** The home's calendar: Sunday first. */
  weekdays: ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'],
  previousMonth: 'החודש הקודם',
  nextMonth: 'החודש הבא',
  noneThatDay: 'אין אירועים ביום הזה.',
  /** A day button's name, e.g. "7 בדצמבר, אירוע אחד". */
  dayName: (day: string, count: number) =>
    `${day}, ${count === 0 ? 'אין אירועים' : count === 1 ? 'אירוע אחד' : `${count} אירועים`}`,
  empty: 'אין אירועים להצגה.',
  emptyText: 'אירועים שיתווספו יופיעו כאן.',
  /** Read before the values that only an icon labels on screen. */
  timeLabel: 'שעה: ',
  placeLabel: 'מקום: ',
  /** The share control on an event: its name, and what it says after copying. */
  share: 'שיתוף האירוע',
  shareCopied: 'הקישור לאירוע הועתק',
  shareFailed: 'לא הצלחנו להעתיק את הקישור',
  cancelled: 'בוטל',
  changed: 'עודכן',
  /** The back button's name, by destination. */
  backHome: 'בית',
  errorTitle: 'לא הצלחנו לטעון את האירועים',
  meta: {
    list: 'אירועים · ועד ההורים',
  },
} as const;
