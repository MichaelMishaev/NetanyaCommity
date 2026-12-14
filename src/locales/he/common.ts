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
    moreMenu: 'עוד באתר',
    adminEntry: 'כניסת מנהל',
    adminEntryHint: 'באמצעות סיסמה',
  },
  tabs: {
    label: 'ניווט ראשי',
    home: 'בית',
    suppliers: 'ספקים',
    bylaws: 'תקנון',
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
  /**
   * Installing the site as an app (D-021). iPhone has no install dialog, so its steps describe the menu
   * items instead of quoting them: their wording differs between iOS versions.
   */
  install: {
    button: 'התקנה',
    sheetTitle: 'התקנת האפליקציה',
    sheetLead: 'מוסיפים את האתר למסך הבית, והוא נפתח כמו אפליקציה, עם הלוגו.',
    steps: [
      'לחצו על כפתור השיתוף. אם הוא לא מופיע, הוא בתפריט ⋯.',
      'בחרו בהוספה למסך הבית. אם צריך, גללו מעט למטה.',
      'אשרו את ההוספה.',
    ],
    inAppNote: 'הקישור נפתח בתוך אפליקציה אחרת? פתחו אותו קודם בספארי.',
    close: 'סגירה',
  },
  /** Sending the site on from inside the installed app (D-048). */
  share: {
    button: 'שיתוף',
    sheetTitle: 'שיתוף האפליקציה',
    sheetLead: 'שולחים את הקישור לאפליקציה.',
    directoryTitle: 'שיתוף רשימת הספקים',
    directoryLead: 'שולחים קישור לכל רשימת הספקים.',
    whatsapp: 'שליחה בוואטסאפ',
    copy: 'העתקת הקישור',
    copied: 'הקישור הועתק',
    copyFailed: 'לא הצלחנו להעתיק. אפשר להעתיק מכאן:',
    more: 'אפשרויות נוספות',
    close: 'סגירה',
  },
  /** The page the installed app shows when there is no connection (D-021). */
  offline: {
    pageTitle: 'אין חיבור · ועד ההורים',
    title: 'אין חיבור לאינטרנט',
    text: 'האתר מציג מידע עדכני, ולכן צריך חיבור. כשהחיבור יחזור, הדף ייטען מעצמו.',
    logoAlt: 'ועד ההורים העירוני נתניה',
  },
} as const;
