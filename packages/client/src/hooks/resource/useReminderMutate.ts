import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { createReminder, deleteReminder, updateReminder } from '~/apis/reminder.api';
import { useToast } from '~/components/ui';
import type { Reminder, ReminderPriority } from '~/models/reminder.model';
import { queryKeys } from '~/modules/query-key-factory';

export default function useReminderMutate() {
    const toast = useToast();
    const queryClient = useQueryClient();

    const mutate = useCallback(
        async (operation: () => Promise<{ type: string; errors?: { message: string }[] }>) => {
            try {
                const response = await operation();
                if (response.type === 'error') {
                    toast(response.errors?.[0]?.message || 'Could not save reminder. Try again.');
                    return false;
                }
                await queryClient.invalidateQueries({
                    queryKey: queryKeys.reminders.all(),
                    exact: false,
                });
                return true;
            } catch (error) {
                toast(error instanceof Error ? error.message : 'Could not save reminder. Try again.');
                return false;
            }
        },
        [queryClient, toast],
    );

    const onCreate = useCallback(
        async (
            noteId: string,
            reminderDate: Date,
            priority: ReminderPriority = 'medium',
            onSuccess?: () => void,
            content?: string,
        ) => {
            const success = await mutate(() =>
                createReminder({
                    noteId,
                    reminderDate,
                    priority,
                    content,
                }),
            );
            if (success) onSuccess?.();
            return success;
        },
        [mutate],
    );

    const onUpdate = useCallback(
        async function update(
            id: string,
            noteId: string,
            params: {
                reminderDate?: Date;
                completed?: boolean;
                priority?: ReminderPriority;
                content?: string;
            },
            onSuccess?: () => void,
        ) {
            const success = await mutate(() =>
                updateReminder({
                    id,
                    ...params,
                }),
            );
            if (success) {
                if (params.completed === true) {
                    toast('Reminder completed', {
                        duration: 6000,
                        action: {
                            label: 'Undo',
                            onClick: () => {
                                void update(id, noteId, { completed: false });
                            },
                        },
                    });
                }
                onSuccess?.();
            }
            return success;
        },
        [mutate, toast],
    );

    const onPostpone = useCallback(
        async (reminder: Reminder, preset: 'hour' | 'tomorrow') => {
            const previousDate = new Date(Number(reminder.reminderDate));
            const reminderDate = new Date();
            if (preset === 'hour') reminderDate.setTime(reminderDate.getTime() + 60 * 60_000);
            else {
                reminderDate.setDate(reminderDate.getDate() + 1);
                reminderDate.setHours(9, 0, 0, 0);
            }
            const noteId = String(reminder.noteId);
            const success = await onUpdate(reminder.id, noteId, { reminderDate });
            if (success) {
                toast(preset === 'hour' ? 'Moved to 1 hour from now' : 'Moved to tomorrow 9:00', {
                    duration: 6000,
                    action: {
                        label: 'Undo',
                        onClick: () => {
                            void onUpdate(reminder.id, noteId, { reminderDate: previousDate });
                        },
                    },
                });
            }
            return success;
        },
        [onUpdate, toast],
    );

    const onDelete = useCallback(
        async (id: string, _noteId: string, onSuccess?: () => void) => {
            const success = await mutate(() => deleteReminder(id));
            if (success) onSuccess?.();
            return success;
        },
        [mutate],
    );

    return {
        onCreate,
        onUpdate,
        onPostpone,
        onDelete,
    };
}
