import { describe, expect, it } from 'vitest';
import { covers, difference, toAccess } from './access.js';

const access = (name: string, ...permissions: string[]) => toAccess([{ name, permissions }]);

describe('covers', () => {
  it('needs every permission of the other side', () => {
    const actor = access('support', 'users:read', 'roles:manage');
    expect(covers(actor, access('reader', 'users:read'))).toBe(true);
    expect(covers(actor, access('empty'))).toBe(true);
    expect(covers(actor, access('writer', 'users:read', 'users:write'))).toBe(false);
  });

  it('needs the admin role for the admin role, whatever the permissions are', () => {
    const almostAdmin = access('deputy', 'users:read', 'roles:manage');
    expect(covers(almostAdmin, access('admin', 'users:read'))).toBe(false);
    expect(covers(almostAdmin, access('admin'))).toBe(false);
    expect(covers(access('admin', 'users:read'), access('admin', 'users:read'))).toBe(true);
  });
});

describe('toAccess', () => {
  it('combines the permissions of all roles', () => {
    const combined = toAccess([
      { name: 'a', permissions: ['users:read'] },
      { name: 'b', permissions: ['users:read', 'audit:read'] },
    ]);
    expect([...combined.roles]).toEqual(['a', 'b']);
    expect([...combined.permissions]).toEqual(['users:read', 'audit:read']);
  });
});

describe('difference', () => {
  it('lists what was added and removed', () => {
    expect(difference(['a', 'b'], ['b', 'c'])).toEqual({ added: ['c'], removed: ['a'] });
    expect(difference(['a'], ['a'])).toEqual({ added: [], removed: [] });
  });
});
