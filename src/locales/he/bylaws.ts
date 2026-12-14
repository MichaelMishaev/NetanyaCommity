/**
 * Strings of the bylaws page and of the links to the original document (D-020). The bylaws themselves are
 * content, in `src/content/bylaws.ts`.
 */
export const bylaws = {
  meta: { title: 'תקנון ועד עירוני · ועד ההורים' },
  /** The top bar's back button, to the home. */
  back: 'בית',
  /** Under the document's name. */
  subtitle: 'התקנון של מועצת ההורים העירונית בנתניה',
  chaptersNav: 'פרקי התקנון',
  /** The retro page (D-029): the cover's stamp, the contents heading, a chapter's number and the way back up. */
  stamp: 'העתק לקריאה',
  /** The small round stamp at the foot of each chapter's sheet, above the chapter's number. */
  sheetStamp: 'העתק',
  tocTitle: 'תוכן העניינים',
  chapterNumber: (n: number) => `פרק ${n}`,
  backToToc: 'חזרה לתוכן העניינים',
  /** Beside the original PDF link. The original document is the binding one. */
  sourceNote:
    'זהו העתק נוח לקריאה של התקנון, מתוך אתר בית ספר בארי נתניה. הנוסח המחייב הוא המסמך המקורי, שכולל גם את טופסי ההצהרה לחתימה.',
  pdfLink: 'המסמך המקורי (PDF)',
  pageLink: 'התקנון באתר בארי',
  /** Read after the name of a link that leaves the site. */
  newTab: ' (נפתח בלשונית חדשה)',
} as const;
