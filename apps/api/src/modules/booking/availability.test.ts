import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { describe, expect, it } from 'vitest';
import {
  availability,
  isSlotAvailable,
  localDate,
  weekdayOf,
  type AvailabilityInput,
  type Slot,
} from './availability';

const TZ = 'America/Sao_Paulo'; // UTC-3, no DST
const TUESDAY = '2027-01-05';

/** Instant of a wall-clock time in São Paulo. */
const sp = (hhmm: string, date = TUESDAY) => fromZonedTime(`${date}T${hhmm}:00`, TZ);
/** Slot starts as São Paulo "HH:MM". */
const starts = (slots: Slot[]) => slots.map((s) => formatInTimeZone(s.startsAt, TZ, 'HH:mm'));

/** Tuesday 09–19, 30-min service, 15-min grid, booked the day before. */
function input(overrides: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    date: TUESDAY,
    timeZone: TZ,
    now: sp('09:00', '2027-01-04'),
    serviceDurationMin: 30,
    barberDoesService: true,
    isClosedDay: false,
    workingHours: [{ weekday: 2, startTime: '09:00', endTime: '19:00' }],
    recurringBlocks: [],
    timeBlocks: [],
    appointments: [],
    rules: { slotStepMinutes: 15, minAdvanceMinutes: 60, maxDaysAhead: 30 },
    ...overrides,
  };
}
const appt = (
  from: string,
  to: string,
  status:
    | 'confirmed'
    | 'cancelled_by_client'
    | 'pending'
    | 'completed'
    | 'no_show'
    | 'cancelled_by_shop' = 'confirmed',
) => ({
  startsAt: sp(from),
  endsAt: sp(to),
  status,
});

describe('helpers', () => {
  it('weekdayOf: 0 = domingo', () => {
    expect(weekdayOf('2027-01-03')).toBe(0);
    expect(weekdayOf(TUESDAY)).toBe(2);
  });

  it('localDate uses the shop time zone, not UTC', () => {
    expect(localDate(new Date('2027-01-05T02:00:00Z'), TZ)).toBe('2027-01-04');
  });
});

describe('availability — the day', () => {
  it('a free day: every 15 min from opening, the last one ending at closing', () => {
    const s = starts(availability(input()));
    expect(s[0]).toBe('09:00');
    expect(s.at(-1)).toBe('18:30');
    expect(s).toHaveLength(39);
  });

  it('answers UTC instants, end = start + duration', () => {
    const [first] = availability(input());
    expect(first?.startsAt.toISOString()).toBe('2027-01-05T12:00:00.000Z');
    expect(first?.endsAt.toISOString()).toBe('2027-01-05T12:30:00.000Z');
  });

  it('closed day (holiday) → nothing', () => {
    expect(availability(input({ isClosedDay: true }))).toEqual([]);
  });

  it('barber does not do the service → nothing', () => {
    expect(availability(input({ barberDoesService: false }))).toEqual([]);
  });

  it('no working hours that weekday (Monday) → nothing', () => {
    expect(availability(input({ date: '2027-01-04', now: sp('09:00', '2027-01-03') }))).toEqual([]);
  });

  it('edge of the working hours: a 45-min service ends at 19:00 at the latest', () => {
    const s = starts(availability(input({ serviceDurationMin: 45 })));
    expect(s.at(-1)).toBe('18:15');
    expect(s).not.toContain('18:30');
  });

  it('several ranges in a day: the grid restarts at each range', () => {
    const s = starts(
      availability(
        input({
          workingHours: [
            { weekday: 2, startTime: '09:00', endTime: '12:00' },
            { weekday: 2, startTime: '14:10', endTime: '16:00' },
          ],
        }),
      ),
    );
    expect(s).toContain('11:30');
    expect(s).not.toContain('11:45'); // would end 12:15
    expect(s).not.toContain('14:00');
    expect(s.filter((t) => t >= '14:00').slice(0, 2)).toEqual(['14:10', '14:25']);
  });

  it('slot step from the rules', () => {
    const s = starts(
      availability(
        input({ rules: { slotStepMinutes: 20, minAdvanceMinutes: 0, maxDaysAhead: 30 } }),
      ),
    );
    expect(s.slice(0, 4)).toEqual(['09:00', '09:20', '09:40', '10:00']);
  });
});

describe('availability — what takes time away', () => {
  it('a service that does not fit a gap is not offered there', () => {
    // free 09:30–09:55 (25 min) between two appointments
    const s = starts(
      availability(input({ appointments: [appt('09:00', '09:30'), appt('09:55', '10:25')] })),
    );
    expect(s).not.toContain('09:30');
    expect(s).not.toContain('09:45');
    expect(s[0]).toBe('10:30');
  });

  it('grid, not "right after": after 09:00–09:40 the next slot is 09:45', () => {
    const s = starts(availability(input({ appointments: [appt('09:00', '09:40')] })));
    expect(s[0]).toBe('09:45');
  });

  it('only appointments holding a slot count; cancelled ones free it', () => {
    const blocking = ['pending', 'confirmed', 'completed', 'no_show'] as const;
    for (const status of blocking) {
      const s = starts(availability(input({ appointments: [appt('10:00', '10:30', status)] })));
      expect(s, status).not.toContain('10:00');
    }
    for (const status of ['cancelled_by_client', 'cancelled_by_shop'] as const) {
      const s = starts(availability(input({ appointments: [appt('10:00', '10:30', status)] })));
      expect(s, status).toContain('10:00');
    }
  });

  it('lunch (recurring block): no slot touching 12:00–13:00', () => {
    const lunch = {
      weekday: 2,
      startTime: '12:00',
      endTime: '13:00',
      validFrom: '2027-01-01',
      validUntil: null,
    };
    const s = starts(availability(input({ recurringBlocks: [lunch] })));
    expect(s).toContain('11:30'); // ends exactly at 12:00
    for (const t of ['11:45', '12:00', '12:30', '12:45']) expect(s).not.toContain(t);
    expect(s).toContain('13:00');
  });

  it('recurring blocks only apply on their weekday and inside their validity', () => {
    const lunch = { weekday: 2, startTime: '12:00', endTime: '13:00' };
    const has12 = (b: AvailabilityInput['recurringBlocks'][number]) =>
      starts(availability(input({ recurringBlocks: [b] }))).includes('12:00');

    expect(has12({ ...lunch, validFrom: '2027-01-06', validUntil: null })).toBe(true); // not yet
    expect(has12({ ...lunch, validFrom: '2026-01-01', validUntil: '2027-01-04' })).toBe(true); // over
    expect(has12({ ...lunch, weekday: 3, validFrom: '2026-01-01', validUntil: null })).toBe(true);
    expect(has12({ ...lunch, validFrom: TUESDAY, validUntil: TUESDAY })).toBe(false); // that day only
  });

  it('one-off block (barber or whole shop)', () => {
    const s = starts(
      availability(input({ timeBlocks: [{ startsAt: sp('14:00'), endsAt: sp('15:30') }] })),
    );
    expect(s).toContain('13:30');
    for (const t of ['13:45', '14:00', '15:00', '15:15']) expect(s).not.toContain(t);
    expect(s).toContain('15:30');
  });

  it('a block started the day before and ending mid-morning', () => {
    const block = { startsAt: sp('18:00', '2027-01-04'), endsAt: sp('10:00') };
    expect(starts(availability(input({ timeBlocks: [block] })))[0]).toBe('10:00');
  });

  it('everything blocked → nothing', () => {
    const block = { startsAt: sp('00:00'), endsAt: sp('23:59') };
    expect(availability(input({ timeBlocks: [block] }))).toEqual([]);
  });
});

describe('availability — when you may book', () => {
  it('minimum advance: at 10:20 with 60 min, the first slot is 11:30', () => {
    const s = starts(availability(input({ now: sp('10:20') })));
    expect(s[0]).toBe('11:30');
  });

  it('a slot exactly at now + advance is offered', () => {
    expect(starts(availability(input({ now: sp('10:30') })))[0]).toBe('11:30');
  });

  it('a past day → nothing', () => {
    expect(availability(input({ now: sp('09:00', '2027-01-06') }))).toEqual([]);
  });

  it('window: up to today + maxDaysAhead, inclusive', () => {
    const everyDay = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      weekday,
      startTime: '09:00',
      endTime: '19:00',
    }));
    const base = { workingHours: everyDay, now: sp('09:00', '2027-01-04') }; // today = 04/01
    expect(availability(input({ ...base, date: '2027-02-03' }))).not.toEqual([]); // +30
    expect(availability(input({ ...base, date: '2027-02-04' }))).toEqual([]); // +31
  });

  it("window counts the shop's today: 23:00 in São Paulo is still the 4th (05/01 in UTC)", () => {
    const everyDay = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      weekday,
      startTime: '09:00',
      endTime: '19:00',
    }));
    const base = {
      workingHours: everyDay,
      now: new Date('2027-01-05T02:00:00Z'), // 04/01 23:00 in São Paulo
      rules: { slotStepMinutes: 15, minAdvanceMinutes: 60, maxDaysAhead: 1 },
    };
    expect(availability(input({ ...base, date: '2027-01-05' }))).not.toEqual([]);
    expect(availability(input({ ...base, date: '2027-01-06' }))).toEqual([]);
  });

  it('works in another time zone (New York, summer: UTC-4)', () => {
    const ny = 'America/New_York';
    const [first] = availability(
      input({
        date: '2027-07-06',
        timeZone: ny,
        now: new Date('2027-07-01T12:00:00Z'),
        workingHours: [{ weekday: 2, startTime: '09:00', endTime: '10:00' }],
      }),
    );
    expect(first?.startsAt.toISOString()).toBe('2027-07-06T13:00:00.000Z');
  });
});

describe('isSlotAvailable (server re-check of a booking)', () => {
  it('true only for an exact free slot', () => {
    const i = input({ appointments: [appt('10:00', '10:30')] });
    expect(isSlotAvailable(i, sp('09:00'))).toBe(true);
    expect(isSlotAvailable(i, sp('09:05'))).toBe(false); // off the grid
    expect(isSlotAvailable(i, sp('10:00'))).toBe(false); // taken
    expect(isSlotAvailable(i, sp('18:45'))).toBe(false); // would end after closing
  });
});
