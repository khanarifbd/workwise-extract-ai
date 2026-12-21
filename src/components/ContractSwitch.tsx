import { CONTRACTS, getActiveContract, switchContract } from '@/lib/contract';
import { cn } from '@/lib/utils';

/** NPH / Basildon selector. Picking the other side reloads the Genie so only
 *  that contract's jobs are ever on screen. */
export const ContractSwitch = ({ className }: { className?: string }) => {
  const active = getActiveContract();
  return (
    <div
      role="group"
      aria-label="Contract"
      className={cn('inline-flex items-center rounded-full border border-border bg-muted/60 p-0.5', className)}
    >
      {CONTRACTS.map((c) => {
        const isActive = c.id === active;
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={isActive}
            title={isActive ? `You are in the ${c.title}` : `Switch to the ${c.title}`}
            onClick={() => switchContract(c.id)}
            className={cn(
              'px-3 py-1 rounded-full text-xs font-semibold transition-colors',
              isActive
                ? c.id === 'basildon'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-foreground text-background shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {c.name}
          </button>
        );
      })}
    </div>
  );
};
