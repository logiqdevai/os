import { DEFAULT_REMINDER_WINDOWS, dueWindow, reminderWindows } from './contract-reminders.utils';

describe('reminderWindows', () => {
    it('uses the default windows without a type and sorts / dedupes a type list', () => {
        expect(reminderWindows(null)).toEqual(DEFAULT_REMINDER_WINDOWS);
        expect(reminderWindows({ reminder_windows_days: [7, 30, 30, 180, -1] })).toEqual([180, 30, 7]);
        expect(reminderWindows({ reminder_windows_days: [] })).toEqual([]);
    });
});

describe('dueWindow', () => {
    const w = [90, 60, 30, 14, 7];
    it('is null before the largest window and after the date', () => {
        expect(dueWindow(w, 91, null)).toBeNull();
        expect(dueWindow(w, -1, null)).toBeNull();
    });
    it('sends the window just entered', () => {
        expect(dueWindow(w, 90, null)).toBe(90);
        expect(dueWindow(w, 75, 90)).toBeNull();
        expect(dueWindow(w, 60, 90)).toBe(60);
    });
    it('sends only the smallest missed window, once', () => {
        expect(dueWindow(w, 10, null)).toBe(14);
        expect(dueWindow(w, 10, 14)).toBeNull();
        expect(dueWindow(w, 0, 14)).toBe(7);
        expect(dueWindow(w, 0, 7)).toBeNull();
    });
});
