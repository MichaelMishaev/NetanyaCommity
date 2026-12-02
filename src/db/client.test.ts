import { describe, expect, it, vi } from 'vitest';

const postgres = vi.hoisted(() => vi.fn(() => ({ end: async () => {}, options: { parsers: {}, serializers: {} } })));
vi.mock('postgres', () => ({ default: postgres }));

import { createDb } from './client';

describe('createDb', () => {
  it('gives the driver a 10 second connect timeout, so an unreachable database fails instead of hanging', () => {
    createDb('postgres://u:p@localhost:5433/netanya_test');

    expect(postgres).toHaveBeenCalledWith('postgres://u:p@localhost:5433/netanya_test', expect.objectContaining({ connect_timeout: 10 }));
  });
});
