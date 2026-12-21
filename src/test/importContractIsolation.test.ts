import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storeActiveContract } from '@/lib/contract';

const database = vi.hoisted(() => ({ rows: [] as Record<string, any>[] }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      let rows = [...database.rows];
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => { rows = rows.filter(row => row[key] === value); return query; },
        is: (key: string, value: unknown) => { rows = rows.filter(row => row[key] === value); return query; },
        ilike: (key: string, value: string) => {
          const pattern = value.toLowerCase().replace(/%/g, '');
          rows = rows.filter(row => value.includes('%')
            ? String(row[key]).toLowerCase().includes(pattern)
            : String(row[key]).toLowerCase() === pattern);
          return query;
        },
        not: (key: string, _operator: string, value: unknown) => { rows = rows.filter(row => row[key] !== value); return query; },
        limit: (count: number) => { rows = rows.slice(0, count); return query; },
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (resolve: (result: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(resolve),
      };
      return query;
    },
  },
}));

import { checkDuplicateJobNumber, checkInsulationDuplicates, findExistingJobByAddressOrNumber } from '@/lib/api';

const row = (contract: string, overrides: Record<string, unknown> = {}) => ({
  id: `${contract}-job`, contract, job_number: 'DOOR-100', category_id: 'doors',
  address: '12 High Street, SS14 1AA', deleted_at: null, ...overrides,
});

describe('import duplicate checks stay within the selected contract', () => {
  beforeEach(() => { sessionStorage.clear(); database.rows = []; });

  it.each(['basildon', 'nph'])('%s ignores the other contract but detects its own job across categories', async contract => {
    storeActiveContract(contract as 'basildon' | 'nph');
    const other = contract === 'basildon' ? 'nph' : 'basildon';
    database.rows = [row(other)];
    expect(await checkDuplicateJobNumber('door-100')).toBeNull();
    database.rows.push(row(contract, { category_id: 'another-category' }));
    expect((await checkDuplicateJobNumber('door-100'))?.id).toBe(`${contract}-job`);
  });

  it('ignores deleted jobs in the active contract', async () => {
    database.rows = [row('basildon', { deleted_at: '2026-12-21' })];
    expect(await checkDuplicateJobNumber('DOOR-100')).toBeNull();
  });

  it('number and address merge lookups ignore the other contract', async () => {
    database.rows = [row('nph')];
    expect(await findExistingJobByAddressOrNumber('DOOR-100', '12 High Street, SS14 1AA', 'doors')).toBeNull();
    expect(await findExistingJobByAddressOrNumber('NEW-100', '12 High Street, SS14 1AA', 'doors')).toBeNull();
    database.rows.push(row('basildon'));
    expect((await findExistingJobByAddressOrNumber('NEW-100', '12 High Street, SS14 1AA', 'doors'))?.id).toBe('basildon-job');
  });

  it('insulation address duplicates only match the active contract', async () => {
    database.rows = [row('nph')];
    expect(await checkInsulationDuplicates('12 High Street, SS14 1AA', 'doors')).toEqual({ isDuplicate: false });
    database.rows.push(row('basildon'));
    expect((await checkInsulationDuplicates('12 High Street, SS14 1AA', 'doors')).matchedJob?.id).toBe('basildon-job');
  });
});