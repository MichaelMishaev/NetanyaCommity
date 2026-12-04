import type { SeedData } from '@/db/seed/types';

/** The visible synthetic vendor with every field filled. The name has a Hebrew gershayim (״) on purpose. */
export const FULL_VENDOR = {
  name: 'מתנ״ס בדיקה',
  address: 'רחוב הבדיקה 12, עיר בדיקה',
  phone: '09-8308811',
} as const;

/** Exactly 120 Hebrew characters (the name limit): long, wrapping, no address and no phone. */
export const LONG_VENDOR_NAME =
  'ספק בדיקה עם שם ארוך מאוד שנועד לבדוק שהטקסט נשבר בשורות ואינו גולש הצידה במסך צר של טלפון גם כשאין לו כתובת ואין טלפון.';

export const MEMBERS = [
  { fullName: 'נועה בדיקה', positionTitle: 'יו״ר לדוגמה' },
  { fullName: 'איתי לדוגמה', positionTitle: 'סגן יו״ר לדוגמה' },
  { fullName: 'מיכל בדיקתי', positionTitle: 'גזברית לדוגמה' },
] as const;

export const COMMITTEE_NAME = 'הנהגת בדיקה';

/** Synthetic only: never the real names from `src/db/seed/data.ts`. The slug is what the app resolves. */
export const e2eSeedData: SeedData = {
  municipality: { slug: 'netanya', name: 'עיר בדיקה' },
  academicYear: { label: 'תשפ״ז', startsOn: '2026-09-01', endsOn: '2027-08-31' },
  citywideCommittee: { name: COMMITTEE_NAME, members: MEMBERS.map((member) => ({ ...member })) },
  suppliers: [
    { name: FULL_VENDOR.name, address: FULL_VENDOR.address, phone: FULL_VENDOR.phone, note: null },
    { name: LONG_VENDOR_NAME, address: null, phone: null, note: null },
  ],
  categories: [
    { name: 'סוג בדיקה ראשון', icon: 'building', hue: 'sky' },
    { name: 'סוג בדיקה שני', icon: 'camera', hue: 'coral' },
  ],
  importEditorName: 'ייבוא בדיקה',
};
