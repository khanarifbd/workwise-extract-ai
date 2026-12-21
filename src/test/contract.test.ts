import { describe, it, expect, beforeEach } from 'vitest';
import { getActiveContract, storeActiveContract, isInActiveContract, getContractInfo } from '@/lib/contract';

describe('contract selection', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });

  it('starts in NPH when nothing has been chosen', () => {
    expect(getActiveContract()).toBe('nph');
  });

  it('Basildon is titled "Basildon Genie"', () => {
    expect(getContractInfo('basildon').title).toBe('Basildon Genie');
  });

  it('each side only accepts its own jobs', () => {
    storeActiveContract('basildon');
    expect(isInActiveContract({ contract: 'basildon' })).toBe(true);
    expect(isInActiveContract({ contract: 'nph' })).toBe(false);
    expect(isInActiveContract({})).toBe(false); // unlabelled rows are NPH
    storeActiveContract('nph');
    expect(isInActiveContract({ contract: 'basildon' })).toBe(false);
    expect(isInActiveContract({})).toBe(true);
  });

  it("a tab's own choice wins over the saved default", () => {
    localStorage.setItem('genie.contract', 'basildon');
    sessionStorage.setItem('genie.contract', 'nph');
    expect(getActiveContract()).toBe('nph');
  });
});
