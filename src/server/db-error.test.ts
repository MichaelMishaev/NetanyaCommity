import { describe, expect, it } from 'vitest';
import { DrizzleQueryError } from 'drizzle-orm';
import { databaseErrorInfo, isQueryError, isUniqueViolation } from './db-error';

/** A driver error inside the REAL Drizzle wrapper (which never sets its own `name`: it reads "Error"). */
function wrapped(driver: Record<string, unknown>): DrizzleQueryError {
  const inner = Object.assign(new Error('driver message'), driver);
  return new DrizzleQueryError('insert into supplier values ($1)', ['secret'], inner);
}

describe('databaseErrorInfo', () => {
  it('finds the code and constraint on the cause of a Drizzle query error', () => {
    expect(databaseErrorInfo(wrapped({ code: '23505', constraint_name: 'supplier_name_key' }))).toEqual({
      code: '23505',
      constraint: 'supplier_name_key',
    });
  });

  it('finds a code on the error itself', () => {
    expect(databaseErrorInfo(Object.assign(new Error('x'), { code: '22P02' }))).toMatchObject({ code: '22P02' });
  });

  it('is null for errors without a code, and for non-errors', () => {
    expect(databaseErrorInfo(new Error('boom'))).toBeNull();
    expect(databaseErrorInfo('text')).toBeNull();
    expect(databaseErrorInfo(null)).toBeNull();
  });

  it('reports a driver or system code as it is', () => {
    expect(databaseErrorInfo(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }))).toMatchObject({
      code: 'ECONNREFUSED',
    });
  });

  it('stops after five levels, so a cyclic cause chain ends', () => {
    const a: { cause?: unknown } = {};
    a.cause = a;
    expect(databaseErrorInfo(a)).toBeNull();
  });
});

describe('isUniqueViolation', () => {
  it('is true for a 23505 on the named constraint anywhere in the chain', () => {
    expect(isUniqueViolation(wrapped({ code: '23505', constraint_name: 'supplier_name_key' }), 'supplier_name_key')).toBe(true);
  });

  it('is false for another constraint, another code, or no database error', () => {
    expect(isUniqueViolation(wrapped({ code: '23505', constraint_name: 'other' }), 'supplier_name_key')).toBe(false);
    expect(isUniqueViolation(wrapped({ code: '23503', constraint_name: 'supplier_name_key' }), 'supplier_name_key')).toBe(false);
    expect(isUniqueViolation(new Error('x'), 'supplier_name_key')).toBe(false);
  });
});

describe('isQueryError', () => {
  it('is true for the real Drizzle wrapper, whatever it wraps (even a code-less plain Error)', () => {
    expect(new DrizzleQueryError('select 1', [], new Error('x')).name).toBe('Error');
    expect(isQueryError(new DrizzleQueryError('select 1', [], new Error('x')))).toBe(true);
    expect(isQueryError(wrapped({ code: 'CONNECTION_CLOSED' }))).toBe(true);
  });

  it('is true when the wrapper is further down the cause chain', () => {
    expect(isQueryError(new Error('outer', { cause: wrapped({ code: 'CONNECTION_CLOSED' }) }))).toBe(true);
  });

  it('is true for an error carrying query and params, or a driver PostgresError', () => {
    expect(isQueryError(Object.assign(new Error('x'), { query: 'select 1', params: [] }))).toBe(true);
    expect(isQueryError(Object.assign(new Error('x'), { name: 'PostgresError' }))).toBe(true);
  });

  it('is false for a plain error, a connection error and non-errors', () => {
    expect(isQueryError(new Error('boom'))).toBe(false);
    expect(isQueryError(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }))).toBe(false);
    expect(isQueryError('text')).toBe(false);
    expect(isQueryError(null)).toBe(false);
  });
});
