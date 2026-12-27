import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mailTheme } from './mail-theme.js';

const ROOT = new URL('../../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, ROOT), 'utf8');

/** Remove this test if the mails should look different from the web app. */
describe('mailTheme', () => {
  it('has the name of the web app', () => {
    expect(read('index.html')).toContain(`<title>${mailTheme.name}</title>`);
  });

  it('has the colors of the web app', () => {
    const css = read('src/app/accounts/accounts.css');
    const colors = [...css.matchAll(/--([\w-]+): light-dark\((.+), (.+)\);/g)];
    expect(colors).not.toEqual([]);
    for (const [index, scheme] of [mailTheme.light, mailTheme.dark].entries()) {
      const expected = Object.fromEntries(
        colors
          .filter(([, name = '']) => name in scheme)
          .map(([, name = '', ...values]) => [name, values[index]] as const),
      );
      expect(scheme).toEqual(expected);
    }
  });
});
