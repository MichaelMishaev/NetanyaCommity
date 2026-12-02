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
  | { ok: false; reason: 'duplicate'; existingId: string }
  | { ok: false; reason: 'conflict'; current: Supplier }
  | { ok: false; reason: 'not_found' };

export const SUPPLIER_LIMITS = { name: 120, address: 200, phone: 30, editorName: 60 } as const;
