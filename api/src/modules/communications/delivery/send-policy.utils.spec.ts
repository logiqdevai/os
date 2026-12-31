import { quietHoursEnd } from './send-policy.utils';

describe('quietHoursEnd', () => {
    const at = (iso: string) => new Date(iso);

    it('is null without a window or with an empty one', () => {
        expect(quietHoursEnd(at('2026-12-31T22:00:00Z'), null, '08:00', 'UTC')).toBeNull();
        expect(quietHoursEnd(at('2026-12-31T22:00:00Z'), '08:00', '08:00', 'UTC')).toBeNull();
    });

    it('handles a window that crosses midnight', () => {
        expect(quietHoursEnd(at('2026-12-31T22:30:00Z'), '21:00', '08:00', 'UTC')?.toISOString()).toBe('2027-01-01T08:00:00.000Z');
        expect(quietHoursEnd(at('2027-01-01T03:00:00Z'), '21:00', '08:00', 'UTC')?.toISOString()).toBe('2027-01-01T08:00:00.000Z');
        expect(quietHoursEnd(at('2027-01-01T08:00:00Z'), '21:00', '08:00', 'UTC')).toBeNull();
        expect(quietHoursEnd(at('2027-01-01T12:00:00Z'), '21:00', '08:00', 'UTC')).toBeNull();
    });

    it('handles a window inside one day', () => {
        expect(quietHoursEnd(at('2027-01-01T13:15:00Z'), '12:00', '14:00', 'UTC')?.toISOString()).toBe('2027-01-01T14:00:00.000Z');
        expect(quietHoursEnd(at('2027-01-01T11:59:00Z'), '12:00', '14:00', 'UTC')).toBeNull();
    });

    it('uses the time zone', () => {
        // 20:30 UTC is 22:30 in Athens (UTC+2 in winter): quiet until 08:00 Athens = 06:00 UTC.
        expect(quietHoursEnd(at('2026-12-31T20:30:00Z'), '21:00', '08:00', 'Europe/Athens')?.toISOString()).toBe('2027-01-01T06:00:00.000Z');
        expect(quietHoursEnd(at('2026-12-31T20:30:00Z'), '21:00', '08:00', 'UTC')).toBeNull();
    });

    it('falls back to UTC for an unknown time zone', () => {
        expect(quietHoursEnd(at('2026-12-31T22:30:00Z'), '21:00', '08:00', 'Not/AZone')?.toISOString()).toBe('2027-01-01T08:00:00.000Z');
    });
});
