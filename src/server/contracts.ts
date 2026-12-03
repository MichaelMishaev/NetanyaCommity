export type Municipality = { id: string; slug: string; name: string };

export type LeadershipMember = { id: string; fullName: string; positionTitle: string };
export type Leadership = { committeeName: string; academicYearLabel: string; members: LeadershipMember[] };

export type SupplierField = 'name' | 'address' | 'phone';
export type SupplierFields = { name: string; address: string | null; phone: string | null };
export type SupplierListItem = { id: string } & SupplierFields;
export type Supplier = SupplierListItem & { version: number; updatedAt: Date };
export type SupplierRevision = SupplierFields & {
  revision: number; action: 'create' | 'update'; editorName: string | null; createdAt: Date;
};
/** Raw form strings, untrimmed. */
export type SupplierInput = { name: string; address: string; phone: string; editorName: string };
export type FieldErrorCode = 'required' | 'too_long' | 'invalid_phone';
export type FieldErrors = Partial<Record<SupplierField | 'editorName', FieldErrorCode>>;
export type SaveResult =
  | { ok: true; id: string; changed: boolean }
  | { ok: false; reason: 'invalid'; errors: FieldErrors }
  | { ok: false; reason: 'duplicate'; existingId: string | null }
  | { ok: false; reason: 'conflict'; current: Supplier }
  | { ok: false; reason: 'not_found' };

export const SUPPLIER_LIMITS = { name: 120, address: 200, phone: 30, editorName: 60 } as const;

export const LEADERSHIP_LIMITS = { fullName: 80, positionTitle: 80 } as const;
/** A membership as the admin sees it. `id` is the membership's; dates are ISO `YYYY-MM-DD`, null when unknown. */
export type AdminMember = {
  id: string; fullName: string; positionTitle: string; effectiveFrom: string | null; effectiveTo: string | null;
};
export type AdminLeadership = {
  committeeName: string; academicYearLabel: string; active: AdminMember[]; former: AdminMember[];
};
export type MemberInput = { fullName: string; positionTitle: string };
export type MemberErrorCode = 'required' | 'too_long' | 'invalid_date' | 'future_date' | 'before_start';
export type MemberErrors = Partial<Record<keyof MemberInput | 'endDate', MemberErrorCode>>;
export type MemberResult =
  | { ok: true; id: string; changed: boolean }
  | { ok: false; reason: 'invalid'; errors: MemberErrors }
  | { ok: false; reason: 'not_found' };

export const SCHOOL_LIMITS = { name: 80 } as const;
/** A school as the admin sees it; the chairperson and the former ones are of the current academic year. */
export type AdminSchool = {
  id: string; name: string; archived: boolean; chair: AdminMember | null; formerChairs: AdminMember[];
};
export type PublicSchool = { id: string; name: string; chair: { fullName: string; positionTitle: string } | null };
export type SchoolErrorCode = 'required' | 'too_long' | 'duplicate' | 'invalid_date' | 'future_date' | 'before_start';
export type SchoolErrors = Partial<Record<'name' | 'fullName' | 'positionTitle' | 'date', SchoolErrorCode>>;
export type SchoolResult =
  | { ok: true; id: string; changed: boolean }
  | { ok: false; reason: 'invalid'; errors: SchoolErrors }
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'occupied' };
