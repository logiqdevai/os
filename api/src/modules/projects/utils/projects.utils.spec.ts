import { dueWhere } from './projects.utils';

describe('dueWhere', () => {
    const now = new Date('2027-01-06T15:00:00Z'); // Wednesday

    it('week runs Monday to the next Monday (UTC)', () => {
        expect(dueWhere('week', now)).toEqual({ target_completion: { gte: new Date('2027-01-04T00:00:00Z'), lt: new Date('2027-01-11T00:00:00Z') } });
    });

    it('month and quarter use calendar boundaries', () => {
        expect(dueWhere('month', now)).toEqual({ target_completion: { gte: new Date('2027-01-01T00:00:00Z'), lt: new Date('2027-02-01T00:00:00Z') } });
        expect(dueWhere('quarter', new Date('2027-05-20T00:00:00Z'))).toEqual({ target_completion: { gte: new Date('2027-04-01T00:00:00Z'), lt: new Date('2027-07-01T00:00:00Z') } });
    });

    it('overdue only counts open projects with a past target date', () => {
        const w = dueWhere('overdue', now);
        expect(w.target_completion).toEqual({ lt: new Date('2027-01-06T00:00:00Z') });
        expect(w.actual_completion).toBeNull();
    });

    it('none matches projects without a target date', () => {
        expect(dueWhere('none', now)).toEqual({ target_completion: null });
    });
});
