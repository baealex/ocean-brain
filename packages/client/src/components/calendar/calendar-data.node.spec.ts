import { describe, expect, it } from 'vitest';

import type { Note } from '~/models/note.model';
import {
    buildCalendarGridDays,
    getCalendarDateOnlyMonthRange,
    getCalendarMonthRange,
    sortCalendarNotes,
} from './calendar-data';

const createNote = (id: string, createdAt: string, updatedAt: string) => ({ id, createdAt, updatedAt }) as Note;

describe('calendar data', () => {
    it('builds month boundaries from local midnight as absolute timestamps', () => {
        expect(getCalendarMonthRange(2026, 8)).toEqual({
            start: new Date(2026, 7, 1).toISOString(),
            end: new Date(2026, 8, 1).toISOString(),
        });
    });

    it('builds UTC month boundaries for date-only property values', () => {
        expect(getCalendarDateOnlyMonthRange(2026, 8)).toEqual({
            start: '2026-08-01T00:00:00.000Z',
            end: '2026-09-01T00:00:00.000Z',
        });
    });

    it('sorts notes by the date field shown in the calendar', () => {
        const notes = [createNote('older-update', '1000', '3000'), createNote('newer-update', '2000', '1000')];

        expect(sortCalendarNotes(notes, 'create').map((note) => note.id)).toEqual(['older-update', 'newer-update']);
        expect(sortCalendarNotes(notes, 'update').map((note) => note.id)).toEqual(['newer-update', 'older-update']);
        expect(notes.map((note) => note.id)).toEqual(['older-update', 'newer-update']);
    });

    it('builds a Sunday-first month grid with adjacent days and today state', () => {
        const days = buildCalendarGridDays(2026, 8, new Date(2026, 7, 12, 12));

        expect(days).toHaveLength(42);
        expect(days[0]).toMatchObject({ key: '2026-7-26', isCurrentMonth: false, isSunday: true });
        expect(days.find((day) => day.key === '2026-8-12')).toMatchObject({ isCurrentMonth: true, isToday: true });
        expect(days.at(-1)).toMatchObject({ key: '2026-9-5', isCurrentMonth: false });
    });

    it.each([
        [2026, 12, 35, '2026-11-29', '2027-1-2'],
        [2026, 2, 28, '2026-2-1', '2026-2-28'],
        [2028, 2, 35, '2028-1-30', '2028-3-4'],
        [2027, 1, 42, '2026-12-27', '2027-2-6'],
    ])('renders only occupied weeks for %i-%i', (year, month, length, firstKey, lastKey) => {
        const days = buildCalendarGridDays(year, month);

        expect(days).toHaveLength(length);
        expect(days[0].key).toBe(firstKey);
        expect(days.at(-1)?.key).toBe(lastKey);
    });

    it('keeps complete Sunday-first weeks with at least one current-month day', () => {
        for (const year of [2026, 2027, 2028]) {
            for (let month = 1; month <= 12; month += 1) {
                const days = buildCalendarGridDays(year, month);

                expect(days.length % 7).toBe(0);
                expect(days.filter((day) => day.isCurrentMonth)).toHaveLength(new Date(year, month, 0).getDate());
                for (let offset = 0; offset < days.length; offset += 7) {
                    expect(days[offset].isSunday).toBe(true);
                    expect(days.slice(offset, offset + 7).some((day) => day.isCurrentMonth)).toBe(true);
                }
            }
        }
    });
});
