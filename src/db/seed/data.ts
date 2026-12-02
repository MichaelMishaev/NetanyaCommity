import type { SeedData } from './types';

/**
 * The real public data the owner supplied (spec §5; approved for the public repository, D-014).
 * Copied verbatim: positions are the owner's exact wording, and addresses are one free-text field,
 * neither parsed nor completed. Row 6's phone: the sheet shows 533202289 (a spreadsheet dropped the
 * leading 0); the owner confirmed 053-3202289 on 2026-12-02.
 */
export const realData: SeedData = {
  municipality: { slug: 'netanya', name: 'נתניה' },
  academicYear: { label: 'תשפ״ז', startsOn: '2026-09-01', endsOn: '2027-08-31' },
  citywideCommittee: {
    name: 'הנהגת ההורים העירונית',
    members: [
      { fullName: 'אודי ארביב', positionTitle: 'יו״ר הנהגת הורים העירוני' },
      { fullName: 'ענבל ירושלמי', positionTitle: 'מזכירת ועד עירוני' },
      { fullName: 'לילך רובין', positionTitle: 'סגנית חינוך מיוחד' },
      { fullName: 'לירון פריג', positionTitle: 'סגנית ממלכתי דתי' },
      { fullName: 'טלי לוי', positionTitle: 'סגנית על יסודי' },
      { fullName: 'עטרה רפאל', positionTitle: 'סגנית יסודי' },
    ],
  },
  suppliers: [
    { name: 'היכל התרבות נתניה', address: 'רזיאל 4', phone: '09-8308811' },
    { name: 'מתנ"ס דרום – רשת פנאי וקהילה', address: 'בני ברמן 6, נתניה', phone: '09-8353911' },
    { name: 'מרכז קהילתי מזרח נתניה', address: 'עובדיה אברהם הכהן 33, נתניה', phone: '09-8619911' },
    { name: 'מרכז קהילתי דורה-רמת ידין', address: 'נחום 35, נתניה', phone: '09-8356845' },
    { name: 'בית הגדודים', address: 'שדרות בן גוריון, אביחייל', phone: '09-8822212' },
    { name: 'בית ספר צליל עוגות מעוצבות', address: 'פנחס לבון', phone: '053-3202289' },
  ],
  importEditorName: 'ייבוא מהרשימה הקיימת',
};
