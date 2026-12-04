import { describe, expect, it } from 'vitest';
import { diffRevisions, summarizeRevision } from './revision-diff';

const base = { name: 'ספק א', address: 'רחוב 1', phone: '09-8308811', note: null };

describe('diffRevisions', () => {
  it('lists the non-null fields of the first revision, in order', () => {
    expect(diffRevisions(null, base)).toEqual([
      { field: 'name', before: null, after: 'ספק א' },
      { field: 'address', before: null, after: 'רחוב 1' },
      { field: 'phone', before: null, after: '09-8308811' },
    ]);
  });

  it('omits null fields of the first revision', () => {
    expect(diffRevisions(null, { name: 'ספק א', address: null, phone: null, note: null })).toEqual([
      { field: 'name', before: null, after: 'ספק א' },
    ]);
  });

  it('omits unchanged fields', () => {
    expect(diffRevisions(base, { ...base, phone: '053-3202289' })).toEqual([
      { field: 'phone', before: '09-8308811', after: '053-3202289' },
    ]);
  });

  it('is empty when nothing changed', () => {
    expect(diffRevisions(base, { ...base })).toEqual([]);
  });

  it('reports a cleared field as after null, and a new one as before null', () => {
    expect(diffRevisions(base, { name: 'ספק ב', address: null, phone: base.phone, note: null })).toEqual([
      { field: 'name', before: 'ספק א', after: 'ספק ב' },
      { field: 'address', before: 'רחוב 1', after: null },
    ]);
    expect(diffRevisions({ ...base, address: null }, base)).toEqual([
      { field: 'address', before: null, after: 'רחוב 1' },
    ]);
  });
});

describe('summarizeRevision', () => {
  it('a creation lists the values it was added with, in order, without empty ones', () => {
    expect(summarizeRevision(null, { action: 'create', name: 'ספק א', address: null, phone: '09-1234567', note: null })).toEqual({
      kind: 'created',
      values: [
        { field: 'name', value: 'ספק א' },
        { field: 'phone', value: '09-1234567' },
      ],
    });
  });

  it('an update lists only what changed against the revision before it', () => {
    expect(summarizeRevision(base, { action: 'update', ...base, phone: '053-1234567' })).toEqual({
      kind: 'updated',
      changes: [{ field: 'phone', before: '09-8308811', after: '053-1234567' }],
    });
  });

  it('an update keeps a cleared value as a change to null', () => {
    expect(summarizeRevision(base, { action: 'update', ...base, address: null })).toEqual({
      kind: 'updated',
      changes: [{ field: 'address', before: 'רחוב 1', after: null }],
    });
  });

  it('an update with no earlier revision to compare reads as its values, like a creation', () => {
    expect(summarizeRevision(null, { action: 'update', ...base })).toEqual({
      kind: 'created',
      values: [
        { field: 'name', value: 'ספק א' },
        { field: 'address', value: 'רחוב 1' },
        { field: 'phone', value: '09-8308811' },
      ],
    });
  });
});

describe('note and types in the history', () => {
  it('reports a changed note after the phone', () => {
    expect(diffRevisions(base, { ...base, note: 'הערה' })).toEqual([{ field: 'note', before: null, after: 'הערה' }]);
  });

  it('reports a change of types, and none for the same set in another order', () => {
    const typed = { ...base, categoryIds: ['a', 'b'] };
    expect(diffRevisions(typed, { ...base, categoryIds: ['b', 'a'] })).toEqual([]);
    expect(diffRevisions(typed, { ...base, categoryIds: ['c'] })).toEqual([
      { field: 'categories', before: ['a', 'b'], after: ['c'] },
    ]);
  });
});
