// Tells an open tab that a newer version of the app has been published.
// Why: a tab left open keeps running the version it loaded, so a publish does
// not show until the page is reloaded.

const ENTRY_SCRIPT = /assets\/index-[\w-]+\.js/;

/** The main script a page of the app loads, e.g. "assets/index-AbC123.js". */
export const entryScriptOf = (text: string): string | null => text.match(ENTRY_SCRIPT)?.[0] ?? null;

/** True only when both versions are known and they differ. */
export const isNewerBuild = (runningScript: string | null, latestHtml: string): boolean => {
  const latest = entryScriptOf(latestHtml);
  return !!runningScript && !!latest && runningScript !== latest;
};

/** The main script this tab is running, read from the page itself. */
export const runningEntryScript = (): string | null => {
  for (const script of Array.from(document.scripts)) {
    const found = entryScriptOf(script.src || '');
    if (found) return found;
  }
  return null;
};

/** Asks the server for the current page, bypassing every cache. */
export const publishedVersionIsNewer = async (): Promise<boolean> => {
  const running = runningEntryScript();
  if (!running) return false;
  try {
    const res = await fetch(`/index.html?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    return isNewerBuild(running, await res.text());
  } catch {
    return false; // offline: say nothing
  }
};
