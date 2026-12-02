import type { SupplierFields } from '@/server/contracts';

export type SeedData = {
  municipality: { slug: string; name: string };
  /** Dates as ISO `YYYY-MM-DD`. */
  academicYear: { label: string; startsOn: string; endsOn: string };
  /** Members in display order. */
  citywideCommittee: { name: string; members: { fullName: string; positionTitle: string }[] };
  suppliers: SupplierFields[];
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
};
