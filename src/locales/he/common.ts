/** Strings shared by every page: the site, the page shell and the section states. */
export const common = {
  site: {
    title: 'הנהגת ההורים העירונית נתניה',
    shortTitle: 'ועד ההורים',
    description:
      'המרחב של הנהגת ההורים העירונית ושל ועדי ההורים בבתי הספר בנתניה. כאן נשמר הידע משנה לשנה: מי נבחר, אילו ספקים מומלצים, מה נרכש יחד ומתי האירועים.',
  },
  shell: {
    skipLink: 'דלגו לתוכן הראשי',
    logoToTop: 'ועד ההורים העירוני נתניה, תחילת הדף',
    logoToHome: 'ועד ההורים העירוני נתניה, לדף הבית',
  },
  // Only the sections with data have a tab (D-018): בתי ספר and אירועים return when theirs do.
  tabs: {
    label: 'ניווט ראשי',
    home: 'בית',
    suppliers: 'ספקים',
  },
  states: {
    retry: 'טעינה מחדש',
    retrying: 'טוענים מחדש…',
    errorTitle: 'לא הצלחנו לטעון את החלק הזה',
    /** The one "check your connection" line, under every error title. */
    errorText: 'בדקו את החיבור ונסו שוב.',
  },
  notFound: {
    title: 'הדף לא נמצא',
    /** The browser tab of the 404 page, with the site's short name like every page title. */
    pageTitle: 'הדף לא נמצא · ועד ההורים',
    text: 'ייתכן שהקישור שגוי או שהדף הוסר.',
    back: 'לדף הבית',
  },
  /** An unexpected failure of a whole page (error.tsx), or of the site itself (global-error.tsx). */
  failure: {
    title: 'לא הצלחנו להציג את הדף',
    pageTitle: 'שגיאה · ועד ההורים',
  },
  /** Read before a section's count, so a screen reader hears "סה״כ 6". */
  countPrefix: 'סה״כ ',
} as const;
