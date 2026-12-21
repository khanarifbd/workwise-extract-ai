import { describe, expect, it } from 'vitest';
import { entryScriptOf, isNewerBuild } from '@/lib/appVersion';

const page = (script: string) => `<html><head><script type="module" crossorigin src="/${script}"></script></head></html>`;

describe('new published version', () => {
  it('reads the main script from a page', () => {
    expect(entryScriptOf(page('assets/index-CrgVAkiS.js'))).toBe('assets/index-CrgVAkiS.js');
    expect(entryScriptOf('https://allsaints.builders/assets/index-Ab_1-x.js')).toBe('assets/index-Ab_1-x.js');
  });

  it('reports a newer version only when the published script differs', () => {
    expect(isNewerBuild('assets/index-OLD.js', page('assets/index-NEW.js'))).toBe(true);
    expect(isNewerBuild('assets/index-SAME.js', page('assets/index-SAME.js'))).toBe(false);
  });

  it('stays quiet when either version cannot be read', () => {
    expect(isNewerBuild(null, page('assets/index-NEW.js'))).toBe(false);
    expect(isNewerBuild('assets/index-OLD.js', '<html>maintenance</html>')).toBe(false);
  });
});
