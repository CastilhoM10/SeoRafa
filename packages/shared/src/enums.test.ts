import { describe, expect, it } from 'vitest';
import { APPOINTMENT_STATUSES, BLOCKING_APPOINTMENT_STATUSES } from './enums';

describe('appointment statuses', () => {
  it('blocking statuses are a subset of all statuses', () => {
    for (const s of BLOCKING_APPOINTMENT_STATUSES) {
      expect(APPOINTMENT_STATUSES).toContain(s);
    }
  });

  it('cancelled statuses never block a slot', () => {
    expect(BLOCKING_APPOINTMENT_STATUSES).not.toContain('cancelled_by_client');
    expect(BLOCKING_APPOINTMENT_STATUSES).not.toContain('cancelled_by_shop');
  });
});
