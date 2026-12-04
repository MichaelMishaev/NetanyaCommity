import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SupplierRevision } from '@/server/contracts';
import { SupplierHistory } from './SupplierHistory';

// Synthetic data only.
const when = new Date('2026-12-02T10:30:00Z');
const base = { name: 'ספק', address: null, phone: null, editorName: null, createdAt: when };
const revisions: SupplierRevision[] = [
  { ...base, revision: 2, action: 'update', note: 'הערה חדשה', categoryIds: ['b'] },
  { ...base, revision: 1, action: 'create', note: null, categoryIds: ['a'] },
];
const names = { a: 'סוג ראשון', b: 'סוג שני' };

describe('SupplierHistory: note and types', () => {
  it('names the types of a creation and of a change', () => {
    const { container } = render(<SupplierHistory revisions={revisions} categoryNames={names} />);
    const [changed, created] = [...container.querySelectorAll('ol > li')];
    expect(created?.textContent).toContain('סוג: סוג ראשון');
    expect(changed?.textContent).toContain('סוג: סוג ראשון ← סוג שני');
    expect(changed?.textContent).toContain('מה הספק נותן: — ← הערה חדשה');
  });
});
