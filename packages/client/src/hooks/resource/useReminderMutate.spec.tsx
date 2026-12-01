import { act, renderHook } from '@testing-library/react';

import { createReminder, deleteReminder, updateReminder } from '~/apis/reminder.api';
import { queryKeys } from '~/modules/query-key-factory';
import { createQueryClientWrapper, createTestQueryClient } from '~/test/test-utils';

import useReminderMutate from './useReminderMutate';

const mockToast = vi.fn();

vi.mock('~/apis/reminder.api', () => ({
    createReminder: vi.fn(),
    deleteReminder: vi.fn(),
    updateReminder: vi.fn(),
}));

vi.mock('~/components/ui', () => ({
    useToast: () => mockToast,
}));

const renderReminderMutate = () => {
    const queryClient = createTestQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
    const { Wrapper } = createQueryClientWrapper(queryClient);
    const hook = renderHook(() => useReminderMutate(), { wrapper: Wrapper });

    return { ...hook, invalidateSpy };
};

describe('useReminderMutate', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('creates a reminder, invalidates reminder queries, and then calls success', async () => {
        vi.mocked(createReminder).mockResolvedValue({ type: 'success' } as never);
        const onSuccess = vi.fn();
        const { result, invalidateSpy } = renderReminderMutate();

        await act(async () => {
            await result.current.onCreate(
                'note-7',
                new Date('2026-08-08T12:30:00.000Z'),
                'high',
                onSuccess,
                'Follow up',
            );
        });

        expect(createReminder).toHaveBeenCalledWith({
            noteId: 'note-7',
            reminderDate: new Date('2026-08-08T12:30:00.000Z'),
            priority: 'high',
            content: 'Follow up',
        });
        expect(invalidateSpy).toHaveBeenCalledWith({
            queryKey: queryKeys.reminders.all(),
            exact: false,
        });
        expect(invalidateSpy.mock.invocationCallOrder[0]).toBeLessThan(onSuccess.mock.invocationCallOrder[0]);
    });

    it('shows the API error without invalidating or calling success', async () => {
        vi.mocked(createReminder).mockResolvedValue({
            type: 'error',
            errors: [{ message: 'Reminder could not be created' }],
        } as never);
        const onSuccess = vi.fn();
        const { result, invalidateSpy } = renderReminderMutate();

        await act(async () => {
            await result.current.onCreate('note-7', new Date('2026-08-08T12:30:00.000Z'), 'medium', onSuccess);
        });

        expect(mockToast).toHaveBeenCalledWith('Reminder could not be created');
        expect(invalidateSpy).not.toHaveBeenCalled();
        expect(onSuccess).not.toHaveBeenCalled();
    });

    it('forwards explicit update fields and invalidates reminder queries', async () => {
        vi.mocked(updateReminder).mockResolvedValue({ type: 'success' } as never);
        const { result, invalidateSpy } = renderReminderMutate();

        await act(async () => {
            await result.current.onUpdate('reminder-3', 'note-7', {
                completed: false,
                content: '',
            });
        });

        expect(updateReminder).toHaveBeenCalledWith({
            id: 'reminder-3',
            completed: false,
            content: '',
        });
        expect(invalidateSpy).toHaveBeenCalledWith({
            queryKey: queryKeys.reminders.all(),
            exact: false,
        });
    });

    it('deletes a reminder and calls success after invalidation', async () => {
        vi.mocked(deleteReminder).mockResolvedValue({ type: 'success' } as never);
        const onSuccess = vi.fn();
        const { result, invalidateSpy } = renderReminderMutate();

        await act(async () => {
            await result.current.onDelete('reminder-3', 'note-7', onSuccess);
        });

        expect(deleteReminder).toHaveBeenCalledWith('reminder-3');
        expect(invalidateSpy).toHaveBeenCalledWith({
            queryKey: queryKeys.reminders.all(),
            exact: false,
        });
        expect(invalidateSpy.mock.invocationCallOrder[0]).toBeLessThan(onSuccess.mock.invocationCallOrder[0]);
    });

    it('reports a failed completion Undo without claiming success or invalidating again', async () => {
        vi.mocked(updateReminder)
            .mockResolvedValueOnce({ type: 'success' } as never)
            .mockRejectedValueOnce(new Error('Unable to reopen'));
        const { result, invalidateSpy } = renderReminderMutate();
        await act(async () => {
            await result.current.onUpdate('reminder-3', 'note-7', { completed: true });
        });
        const undo = mockToast.mock.calls[0]?.[1]?.action;
        expect(undo.label).toBe('Undo');

        await act(async () => {
            await undo.onClick();
        });

        expect(updateReminder).toHaveBeenLastCalledWith({ id: 'reminder-3', completed: false });
        expect(mockToast).toHaveBeenLastCalledWith('Unable to reopen');
        expect(invalidateSpy).toHaveBeenCalledTimes(1);
    });

    it('reports a failed postpone without showing Undo or invalidating unchanged data', async () => {
        vi.mocked(updateReminder).mockResolvedValue({
            type: 'error',
            errors: [{ message: 'Unable to postpone' }],
        } as never);
        const { result, invalidateSpy } = renderReminderMutate();
        let success: boolean | undefined;

        await act(async () => {
            success = await result.current.onPostpone(
                {
                    id: 'reminder-3',
                    noteId: 7,
                    reminderDate: String(Date.now()),
                    completed: false,
                    createdAt: '',
                    updatedAt: '',
                },
                'hour',
            );
        });

        expect(success).toBe(false);
        expect(mockToast).toHaveBeenCalledExactlyOnceWith('Unable to postpone');
        expect(invalidateSpy).not.toHaveBeenCalled();
    });
});
