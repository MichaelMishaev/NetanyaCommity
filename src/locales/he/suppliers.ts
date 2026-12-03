/**
 * Strings of the vendors pages (spec §6, §7). "Check your connection" is `common.states.errorText`, shared by
 * every error.
 */
export const suppliers = {
  /** The top bar's back button on a vendor's pages, to the list (UX-S8). */
  back: 'ספקים',
  list: {
    title: 'ספקים',
    intro: 'כל אחד יכול להוסיף ספק ולעדכן פרטים. כל שינוי נשמר בהיסטוריה.',
    add: 'הוספת ספק',
    noAddress: 'לא צוינה כתובת',
    noPhone: 'לא צוין טלפון',
    emptyTitle: 'עדיין אין ספקים ברשימה',
    emptyText: 'ספקים שיתווספו יופיעו כאן.',
    errorTitle: 'לא הצלחנו לטעון את רשימת הספקים',
  },
  meta: {
    list: 'ספקים · ועד ההורים',
    add: 'הוספת ספק · ועד ההורים',
    detail: 'פרטי ספק · ועד ההורים',
    edit: 'עריכת ספק · ועד ההורים',
    notFound: 'הספק לא נמצא · ועד ההורים',
  },
  detail: {
    fallbackTitle: 'פרטי ספק',
    edit: 'עריכה',
    addressLabel: 'כתובת',
    phoneLabel: 'טלפון',
    added: 'הספק נוסף',
    saved: 'השינוי נשמר',
    unchanged: 'לא שונה דבר',
    errorTitle: 'לא הצלחנו לטעון את פרטי הספק',
  },
  notFound: {
    title: 'הספק לא נמצא',
    text: 'ייתכן שהקישור שגוי או שהספק כבר לא ברשימה.',
    back: 'לרשימת הספקים',
  },
  failure: {
    title: 'משהו השתבש',
    text: 'הפעולה לא הושלמה. נסו שוב.',
  },
  admin: {
    title: 'ניהול ספקים',
    intro: 'בחירת ספק לצפייה בהיסטוריית השינויים שלו.',
    archived: 'בארכיון',
    hidden: 'גרסה מוסתרת',
    actions: { archive: 'העברה לארכיון', revert: 'שחזור גרסה', hide: 'הסתרת גרסה' },
    confirm: { archive: 'אישור העברה לארכיון', revert: 'אישור שחזור', hide: 'אישור הסתרה' },
    reason: 'סיבה לפעולה',
    replacement: 'מה יוצג במקום הגרסה הנוכחית?',
    choose: 'בחירת פעולה',
    archiveInstead: 'העברה לארכיון והסתרה',
    revisionLabel: (revision: number) => `גרסה ${revision}`,
    saved: 'הפעולה נשמרה.',
    conflict: 'הספק השתנה מאז פתיחת הטופס. יש לרענן את הדף.',
    duplicate: 'השם של הגרסה הזו כבר שייך לספק אחר.',
    invalid: 'לא ניתן לבצע את הפעולה. יש לבדוק את הגרסה ואת הסיבה.',
    failed: 'הפעולה לא נשמרה. אפשר לנסות שוב.',
  },
  history: {
    title: 'היסטוריית שינויים',
    anonymous: 'ללא שם',
    noFieldChanges: 'פעולת ניהול ללא שינוי בפרטי הספק',
    created: 'נוסף לרשימה',
    missing: '—',
    /** A change line reads `{field}{fieldSeparator}{before}{arrow}{after}`; a creation line `{field}{fieldSeparator}{value}`. */
    fieldSeparator: ': ',
    arrow: ' ← ',
    /** The footnote under an entry: `{date, time}{metaSeparator}{editor}`. */
    metaSeparator: ' · ',
    fields: { name: 'שם', address: 'כתובת', phone: 'טלפון' },
  },
  form: {
    newTitle: 'הוספת ספק',
    editTitle: 'עריכת ספק',
    labels: { name: 'שם הספק', address: 'כתובת (לא חובה)', phone: 'טלפון (לא חובה)', editorName: 'השם שלך (לא חובה)' },
    /** `{lead} {landline} {or} {mobile}`; sample numbers that belong to no listed vendor. */
    phoneHint: { lead: 'לדוגמה', or: 'או', landline: '09-1234567', mobile: '053-1234567' },
    editorNameHint: 'יוצג למנהלים בלבד בהיסטוריית השינויים. אפשר להשאיר ריק או לכתוב שם פרטי בלבד.',
    liveNote: 'השינוי יופיע מיד באתר ויישמר בהיסטוריה.',
    honeypot: 'אל תמלאו את השדה הזה',
    submitNew: 'הוספת הספק',
    submitEdit: 'שמירת השינויים',
    submitAnyway: 'שמירה בכל זאת',
    saving: 'שומרים…',
    cancel: 'ביטול',
    errors: {
      required: 'צריך למלא שם',
      tooLong: (max: number) => `הטקסט ארוך מדי (עד ${max} תווים)`,
      invalidPhone: 'מספר הטלפון לא תקין',
    },
    duplicate: 'ספק בשם הזה כבר קיים',
    duplicateLink: 'לספק הקיים',
    /** Followed by `common.states.errorText`. */
    failed: 'לא הצלחנו לשמור.',
    rateLimited: 'יותר מדי שינויים בזמן קצר. נסו שוב בעוד כמה דקות.',
    conflict: 'מישהו אחר שמר שינוי בזמן שערכת',
    /** Said only when the merge was done (FR-I1): the untouched fields now hold the stored values. */
    conflictMerged: 'השדות שלא שינית עודכנו לערכים השמורים עכשיו.',
    /** Always true after a conflict, merged or not. */
    conflictMarked: 'שדה שבו הערך שלך שונה מהשמור מסומן, והערך השמור כתוב מתחתיו.',
    /** Under a field whose value differs from the stored one, before the stored value. */
    conflictField: 'שונה מהערך השמור:',
  },
} as const;
