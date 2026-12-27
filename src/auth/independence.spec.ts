import { expect, it } from 'vitest';

const files = import.meta.glob<string>('./**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

// So that the folder can be moved into another app.
it('needs nothing outside of this folder but React and React Router', () => {
  const outside: string[] = [];
  for (const [path, code] of Object.entries(files)) {
    if (/\.spec\.tsx?$|\/testing\.tsx$/.test(path)) continue;
    for (const [, target = ''] of code.matchAll(/(?:\bfrom|^import) '([^']+)';$/gm)) {
      const isInside = target.startsWith('.')
        ? new URL(target, new URL(path, 'file:///auth/')).pathname.startsWith('/auth/')
        : ['react', 'react-router'].includes(target);
      if (!isInside) outside.push(`${path}: ${target}`);
    }
  }
  expect(Object.keys(files).length).toBeGreaterThan(20);
  expect(outside).toEqual([]);
});
