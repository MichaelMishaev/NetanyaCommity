import { common } from './common';

/** Strings of the information home (spec §6). */
export const home = {
  head: {
    title: 'הנהגת ההורים',
    organisation: 'ועד ההורים העירוני',
    /** Between the organisation, the city and the school year in the organisation line. */
    organisationSeparator: ' · ',
    year: (label: string) => `שנת ${label}`,
    lead: common.site.description,
    shortcutsLabel: 'קפיצה לנושא',
    // Only topics with data have a shortcut (D-018).
    shortcuts: {
      leadership: 'הנהגה',
      suppliers: 'ספקים',
    },
  },
  leadership: {
    title: 'הנהגת ההורים העירונית',
    emptyTitle: 'עדיין לא הוזנו חברי ההנהגה',
    emptyText: 'השמות והתפקידים של חברי ההנהגה יופיעו כאן כשיוזנו.',
    errorTitle: 'לא הצלחנו לטעון את חברי ההנהגה',
    errorText: common.states.errorText,
  },
  /** The sections that have no data yet, one short row each (D-018). */
  soon: {
    title: 'בקרוב באתר',
    schools: { title: 'בתי ספר ונציגים', text: 'יופיעו כאן אחרי הבחירות' },
    events: { title: 'אירועים', text: 'לוחות האירועים לפי סוג יופיעו כאן' },
    purchase: { title: 'רכישות קבוצתיות', text: 'רכישות משותפות יופיעו כאן כשייפתחו' },
    bylaws: { title: 'תקנון ועד עירוני', text: 'התקנון יפורסם כאן' },
  },
  vendors: {
    title: 'ספקים',
    text: 'רשימה פתוחה: כל אחד יכול להוסיף ולעדכן',
  },
} as const;
