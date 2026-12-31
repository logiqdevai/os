import { dayOffIntervals, subtractIntervals, workingIntervals, defaultSchedule } from './availability.utils';

describe('dayOffIntervals', () => {
    it('turns full and half days off into intervals in the schedule time zone', () => {
        const out = dayOffIntervals('Europe/Athens', new Map([['2027-01-11', 'FULL_DAY'], ['2027-01-12', 'FIRST_HALF'], ['2027-01-13', 'SECOND_HALF']] as const));
        // Athens is UTC+2 in January.
        expect(out).toEqual([
            { start: new Date('2027-01-10T22:00:00Z'), end: new Date('2027-01-11T22:00:00Z') },
            { start: new Date('2027-01-11T22:00:00Z'), end: new Date('2027-01-12T10:00:00Z') },
            { start: new Date('2027-01-13T10:00:00Z'), end: new Date('2027-01-13T22:00:00Z') },
        ]);
    });

    it('removes the time off from the working windows', () => {
        const schedule = defaultSchedule('UTC');
        const from = new Date('2027-01-11T00:00:00Z'); // Monday
        const to = new Date('2027-01-14T00:00:00Z');
        const working = workingIntervals(schedule, from, to);
        const off = dayOffIntervals('UTC', new Map([['2027-01-11', 'FULL_DAY'], ['2027-01-12', 'SECOND_HALF']] as const));
        expect(subtractIntervals(working, off)).toEqual([
            { start: new Date('2027-01-12T09:00:00Z'), end: new Date('2027-01-12T12:00:00Z') },
            { start: new Date('2027-01-13T09:00:00Z'), end: new Date('2027-01-13T17:00:00Z') },
        ]);
    });
});
