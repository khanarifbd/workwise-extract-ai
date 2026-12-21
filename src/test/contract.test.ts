import { describe, it, expect, beforeEach } from 'vitest';
import { getActiveContract, storeActiveContract, isInActiveContract, getContractInfo } from '@/lib/contract';

describe('contract selection', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });

  it('always opens on Basildon when nothing has been chosen in this tab', () => {
    expect(getActiveContract()).toBe('basildon');
  });

  it('opens on Basildon even if NPH was used last time in another tab', () => {
    localStorage.setItem('genie.contract', 'nph');
    expect(getActiveContract()).toBe('basildon');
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

  it('NPH stays on screen in the tab where it was picked', () => {
    storeActiveContract('nph');
    expect(getActiveContract()).toBe('nph');
  });
});
