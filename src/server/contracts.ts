export type Municipality = { id: string; slug: string; name: string };

export type LeadershipMember = { id: string; fullName: string; positionTitle: string };
export type Leadership = { committeeName: string; academicYearLabel: string; members: LeadershipMember[] };

export type SupplierField = 'name' | 'address' | 'phone' | 'note';
export type SupplierFields = { name: string; address: string | null; phone: string | null; note: string | null };
/** A vendor's whole snapshot: its fields and its types. */
export type SupplierDetails = SupplierFields & { categoryIds: string[] };
export type CategoryHue = 'sky' | 'leaf' | 'lime' | 'sun' | 'amber' | 'coral';
export type SupplierCategory = { id: string; name: string; icon: string; hue: CategoryHue };
export type SupplierListItem = { id: string } & SupplierDetails;
export type Supplier = SupplierListItem & { version: number; updatedAt: Date };
export type SupplierRevision = SupplierDetails & {
  revision: number; action: 'create' | 'update'; editorName: string | null; createdAt: Date;
};
/** Raw form strings, untrimmed. */
export type SupplierInput = {
  name: string; address: string; phone: string; note: string; editorName: string;
  categoryIds: string[]; newCategory: string; confirmedNewCategory: string;
};
export type FieldErrorCode = 'required' | 'too_long' | 'invalid_phone' | 'too_many' | 'unknown_category';
export type FieldErrors = Partial<Record<SupplierField | 'editorName' | 'categories' | 'newCategory', FieldErrorCode>>;
export type SaveResult =
  | { ok: true; id: string; changed: boolean }
  | { ok: false; reason: 'invalid'; errors: FieldErrors }
  | { ok: false; reason: 'duplicate'; existingId: string | null }
  | { ok: false; reason: 'conflict'; current: Supplier }
  | { ok: false; reason: 'confirm_category'; name: string }
  | { ok: false; reason: 'not_found' };

export const SUPPLIER_LIMITS = {
  name: 120, address: 200, phone: 30, editorName: 60, note: 140, category: 40, categoriesPerSupplier: 5,
} as const;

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
export const SCHOOL_NAME_BATCH_LIMIT = 100;
export type SchoolBatchEntry = MemberInput & { name: string };
export type SchoolNameBatchResult =
  | { ok: true }
  | { ok: false; reason: 'empty' | 'too_many' | 'stale_year' | 'malformed' }
  | { ok: false; reason: 'invalid'; errors: { line: number; code: SchoolErrorCode; field?: keyof MemberInput }[] };
export const SCHOOL_CHAIR_BATCH_LIMIT = 100;
export type SchoolChairEntry = MemberInput & { schoolId: string };
export type SchoolChairRowError = 'school_required' | 'school_unavailable' | 'duplicate_school' | 'occupied' | 'name_required' | 'name_too_long' | 'position_required' | 'position_too_long';
export type SchoolChairBatchResult =
  | { ok: true }
  | { ok: false; reason: 'empty' | 'too_many' | 'stale_year' }
  | { ok: false; reason: 'invalid'; errors: Record<number, SchoolChairRowError> };
export type SchoolResult =
  | { ok: true; id: string; changed: boolean }
  | { ok: false; reason: 'invalid'; errors: SchoolErrors }
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'occupied' };

export const EVENT_LIMITS = { typeName: 60, title: 120, place: 120, description: 1000, contact: 120 } as const;
export type EventStatus = 'scheduled' | 'changed' | 'cancelled';
/** `date` is `YYYY-MM-DD` and `startTime` `HH:MM`, both in Israel. */
export type PublicEvent = {
  id: string; title: string; date: string; startTime: string; place: string | null; description: string | null;
  status: EventStatus; past: boolean;
};
export type AdminEvent = PublicEvent;
/** Raw form strings, untrimmed. `startsAt` is a `datetime-local` value, `YYYY-MM-DDTHH:MM`, in Israel. */
export type EventInput = { title: string; startsAt: string; place: string; description: string };
export type EventErrorCode = 'required' | 'too_long' | 'invalid_date' | 'outside_year';
export type EventErrors = Partial<Record<keyof EventInput, EventErrorCode>>;
export type EventResult =
  | { ok: true; id: string; changed: boolean }
  | { ok: false; reason: 'invalid'; errors: EventErrors }
  | { ok: false; reason: 'not_found' };

export const LIBRARY_LIMITS = {
  category: 60, title: 120, description: 500, fileName: 200, bytes: 25 * 1024 * 1024,
} as const;
export const PROTOCOL_LIMITS = { body: 50000, title: 120 } as const;
/** An uploaded file as a page shows it; `size` is in bytes. */
export type FileInfo = { id: string; name: string; contentType: string; size: number };
