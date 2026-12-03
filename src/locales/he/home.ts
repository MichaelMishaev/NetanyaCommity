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
    // Only topics with data have a shortcut (D-018), in page order.
    shortcuts: {
      leadership: 'הנהגה',
      bylaws: 'תקנון',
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
  /**
   * "מהכיתה ועד העיר" (D-020): the five institutions of the bylaws in the home's own words. Each line is
   * tied to its clause in `content/bylaws-digest.ts`; change a line here only with the clause beside it.
   */
  structure: {
    title: 'מהכיתה ועד העיר',
    intro: 'כך בנויה נציגות ההורים בנתניה, לפי התקנון. זהו תקציר: הנוסח המלא נמצא בתקנון עצמו.',
    levels: { class: 'בכיתה', school: 'בבית הספר', city: 'בעיר' },
    steps: {
      classCommittee: {
        name: 'ועד הורים כיתתי',
        text: 'ועד ההורים של כיתה אחת. נבחר פעם בשנה, ברוב קולות ההורים הנוכחים.',
      },
      schoolCouncil: {
        name: 'מועצת הורים מוסדית',
        text: 'כלל נציגי ועדי הכיתות בבית הספר: הורה אחד מכל ועד כיתתי. מכהנת שנה אחת.',
      },
      schoolCommittee: {
        name: 'ועד הורים מוסדי',
        text: 'נבחר אחת לשנה על ידי מועצת ההורים המוסדית. ככלל מונה 11 עד 15 הורים, כולל היו״ר.',
      },
      cityCouncil: {
        name: 'מועצת ההורים העירונית',
        text: 'נציג אחד מכל בית ספר בעיר: יו״ר ועד ההורים המוסדי או מי מטעמו.',
      },
      cityCommittee: {
        name: 'ועד ההורים העירוני',
        text: 'נבחר על ידי מועצת ההורים העירונית ומכהן שנתיים. מונה 15 חברים.',
      },
    },
    /** Before the links to the chapters the summary was made from. */
    chaptersLead: 'הפרקים בתקנון:',
  },
  /** The bylaws on the home (PRD §4, F08, D-020): the document, four numbers and the chapters. */
  bylaws: {
    title: 'תקנון ועד עירוני',
    /** The link at the end of the section's header, to the full text. */
    readAll: 'התקנון המלא',
    /** Whose document it is, under its name. */
    publisher: 'התקנון של מועצת ההורים העירונית בנתניה',
    factsTitle: 'התקנון במספרים',
    facts: {
      members: 'חברים בוועד ההורים העירוני',
      termYears: 'שנות כהונה לוועד העירוני',
      perSchool: 'נציג מכל בית ספר במועצת ההורים העירונית',
      electionMonths: 'חודשים מתחילת שנת הלימודים לסיום הבחירות העירוניות',
    },
    /** Under the numbers: the chapters they come from, e.g. מתוך הפרקים ״א״ ו״ב״. */
    factsSource: (titles: readonly string[]) => {
      const quoted = titles.map((title) => `״${title}״`);
      const last = quoted.pop();
      if (last === undefined) return '';
      if (quoted.length === 0) return `מתוך הפרק ${last} בתקנון.`;
      return `מתוך הפרקים ${quoted.join(', ')} ו${last} בתקנון.`;
    },
    chaptersTitle: 'פרקי התקנון',
    clauses: (count: number) => (count === 1 ? 'סעיף אחד' : `${count} סעיפים`),
    /** Under the chapters: where the copy came from. Followed by the link to the original. */
    source: 'העתק נוח לקריאה, מתוך אתר בית ספר בארי נתניה.',
  },
  /** The sections that have no data yet, one short row each (D-018). */
  soon: {
    title: 'בקרוב באתר',
    schools: { title: 'בתי ספר ונציגים', text: 'יופיעו כאן אחרי הבחירות' },
    events: { title: 'אירועים', text: 'לוחות האירועים לפי סוג יופיעו כאן' },
    purchase: { title: 'רכישות קבוצתיות', text: 'רכישות משותפות יופיעו כאן כשייפתחו' },
  },
  vendors: {
    title: 'ספקים',
    text: 'רשימה פתוחה: כל אחד יכול להוסיף ולעדכן',
  },
} as const;
