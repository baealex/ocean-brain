import { getTrashDaysLeft } from './trash-retention';

describe('getTrashDaysLeft', () => {
    it.each([
        ['a note deleted just now', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', 30],
        ['a note with part of a day left', '2026-12-01T00:00:00.000Z', '2026-12-30T12:00:00.000Z', 1],
        ['a note past its retention period', '2026-10-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', 0],
        ['a period spanning a daylight saving change', '2026-10-15T12:00:00.000Z', '2026-11-11T12:00:00.000Z', 3],
    ])('counts %s in whole 24-hour days', (_, deletedAt, now, expected) => {
        expect(getTrashDaysLeft(deletedAt, Date.parse(now))).toBe(expected);
    });
});
