import { act, fireEvent, renderHook } from '@testing-library/react';
import useReminderTimeBoundaries from './useReminderTimeBoundaries';

describe('useReminderTimeBoundaries', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 5, 23, 15, 30, 10));
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('refreshes now on focus and preserves the boundaries for repeated events within the same minute', () => {
        const { result } = renderHook(useReminderTimeBoundaries);
        const original = result.current;
        vi.setSystemTime(new Date(2026, 5, 23, 16, 30, 10));

        fireEvent.focus(window);

        expect(result.current.now).toBe(new Date(2026, 5, 23, 16, 30).toISOString());
        expect(result.current.tomorrow).toBe(original.tomorrow);
        const refreshed = result.current;
        vi.setSystemTime(new Date(2026, 5, 23, 16, 30, 20));
        fireEvent.focus(window);
        fireEvent(document, new Event('visibilitychange'));
        expect(result.current).toBe(refreshed);
    });

    it('refreshes after becoming visible but ignores the transition to hidden', () => {
        const visibility = vi.spyOn(document, 'visibilityState', 'get');
        const { result } = renderHook(useReminderTimeBoundaries);
        const original = result.current;
        vi.setSystemTime(new Date(2026, 5, 25, 10));
        visibility.mockReturnValue('hidden');

        fireEvent(document, new Event('visibilitychange'));

        expect(result.current).toBe(original);
        visibility.mockReturnValue('visible');
        fireEvent(document, new Event('visibilitychange'));
        expect(result.current).toEqual({
            now: new Date(2026, 5, 25, 10).toISOString(),
            tomorrow: new Date(2026, 5, 26).toISOString(),
        });
    });

    it('refreshes at each local midnight without requiring a focus event', () => {
        vi.setSystemTime(new Date(2026, 5, 23, 23, 59, 59));
        const { result } = renderHook(useReminderTimeBoundaries);
        const original = result.current;

        act(() => vi.advanceTimersByTime(999));

        expect(result.current).toBe(original);
        act(() => vi.advanceTimersByTime(1));
        expect(result.current).toEqual({
            now: new Date(2026, 5, 24).toISOString(),
            tomorrow: new Date(2026, 5, 25).toISOString(),
        });
        act(() => vi.advanceTimersByTime(new Date(2026, 5, 25).getTime() - Date.now()));
        expect(result.current).toEqual({
            now: new Date(2026, 5, 25).toISOString(),
            tomorrow: new Date(2026, 5, 26).toISOString(),
        });
    });

    it('removes the timer and event listeners when the page unmounts', () => {
        const removeWindowListener = vi.spyOn(window, 'removeEventListener');
        const removeDocumentListener = vi.spyOn(document, 'removeEventListener');
        const { unmount } = renderHook(useReminderTimeBoundaries);

        unmount();

        expect(vi.getTimerCount()).toBe(0);
        expect(removeWindowListener).toHaveBeenCalledWith('focus', expect.any(Function));
        expect(removeDocumentListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    });
});
