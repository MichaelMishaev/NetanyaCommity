import type { CategoryHue, SupplierFields } from '@/server/contracts';

export type SeedData = {
  municipality: { slug: string; name: string };
  /** Dates as ISO `YYYY-MM-DD`. */
  academicYear: { label: string; startsOn: string; endsOn: string };
  /** Members in display order. */
  citywideCommittee: { name: string; members: { fullName: string; positionTitle: string }[] };
  suppliers: SupplierFields[];
  /** Vendor types, in the order they are shown. */
  categories: { name: string; icon: string; hue: CategoryHue }[];
  /** The editor name on each seeded supplier's revision 1. */
  importEditorName: string;
};

/** What one run inserted. */
export type SeedReport = {
  municipality: boolean;
  academicYear: boolean;
  committee: boolean;
  memberships: number;
  suppliers: number;
  categories: number;
};
