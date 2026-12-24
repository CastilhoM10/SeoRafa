import { describe, expect, it } from 'vitest';
import { effectiveRoles, hasAnyRole } from './auth';

describe('effectiveRoles', () => {
  it('superadmin also counts as owner', () => {
    expect([...effectiveRoles(['superadmin'])].sort()).toEqual(['owner', 'superadmin']);
  });

  it('nobody implicitly becomes barber or superadmin', () => {
    const all = effectiveRoles(['client', 'owner', 'superadmin']);
    expect(all.has('barber')).toBe(false);
    expect(effectiveRoles(['owner']).has('superadmin')).toBe(false);
  });
});

describe('hasAnyRole', () => {
  it.each([
    { roles: ['client'], allowed: ['owner'], ok: false },
    { roles: ['owner'], allowed: ['owner'], ok: true },
    { roles: ['superadmin'], allowed: ['owner'], ok: true },
    { roles: ['owner'], allowed: ['superadmin'], ok: false },
    { roles: ['owner'], allowed: ['barber'], ok: false },
    { roles: ['barber'], allowed: ['barber', 'owner'], ok: true },
    { roles: [], allowed: ['client'], ok: false },
  ] as const)('$roles in $allowed → $ok', ({ roles, allowed, ok }) => {
    expect(hasAnyRole(roles, allowed)).toBe(ok);
  });
});
