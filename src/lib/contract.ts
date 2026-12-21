// The Genie holds one copy per client contract. Every job belongs to exactly
// one contract (set in the database from the stream it sits in), and the whole
// office app shows one contract at a time.
export type ContractId = 'nph' | 'basildon';

/** The contract the team portal (field teams' phones) works in. Keep in step
 *  with supabase/functions/_shared/contract.ts. */
export const TEAM_PORTAL_CONTRACT: ContractId = 'basildon';

export const CONTRACTS: { id: ContractId; name: string; title: string }[] = [
  { id: 'nph', name: 'NPH', title: 'NPH Genie' },
  { id: 'basildon', name: 'Basildon', title: 'Basildon Genie' },
];

const STORAGE_KEY = 'genie.contract';
const DEFAULT_CONTRACT: ContractId = 'nph';

export const isContractId = (v: unknown): v is ContractId =>
  CONTRACTS.some((c) => c.id === v);

const read = (store: 'sessionStorage' | 'localStorage'): ContractId | null => {
  try {
    const v = window[store].getItem(STORAGE_KEY);
    return isContractId(v) ? v : null;
  } catch {
    return null;
  }
};

/** The contract this browser tab is working in. The tab's own choice wins, so
 *  two tabs can show different contracts without affecting each other. */
export const getActiveContract = (): ContractId =>
  read('sessionStorage') ?? read('localStorage') ?? DEFAULT_CONTRACT;

export const getContractInfo = (id: unknown = getActiveContract()) =>
  CONTRACTS.find((c) => c.id === id) ?? CONTRACTS[0];

/** Remember the choice for this tab and as the default for new tabs. */
export const storeActiveContract = (id: ContractId) => {
  try { window.sessionStorage.setItem(STORAGE_KEY, id); } catch { /* ignore */ }
  try { window.localStorage.setItem(STORAGE_KEY, id); } catch { /* ignore */ }
};

/** Switch contract and reload, so no job, count or cached list from the other
 *  contract can stay on screen. */
export const switchContract = (id: ContractId) => {
  if (id === getActiveContract()) return;
  storeActiveContract(id);
  // Forget the last screen and cached job lists: they belong to the contract
  // we are leaving.
  try {
    Object.keys(window.sessionStorage)
      .filter((k) => k.startsWith('lastRoute_') || k.startsWith('genie_jobs_cache_'))
      .forEach((k) => window.sessionStorage.removeItem(k));
  } catch { /* ignore */ }
  // Drop the selected stream / open job from the address: they belong to the
  // contract we are leaving.
  const [path] = window.location.hash.replace(/^#/, '').split('?');
  window.location.hash = `#${path || '/'}`;
  window.location.reload();
};

/** True when a database job row belongs to the contract on screen. Rows from
 *  before contracts existed carry no value and are NPH. */
export const isInActiveContract = (row: { contract?: unknown } | null | undefined) =>
  ((row?.contract as string | undefined) ?? 'nph') === getActiveContract();
