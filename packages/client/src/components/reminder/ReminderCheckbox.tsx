import { useState } from 'react';
import { Checkbox } from '~/components/ui';
import type useReminderMutate from '~/hooks/resource/useReminderMutate';
import type { Reminder } from '~/models/reminder.model';

interface ReminderCheckboxProps {
    reminder: Reminder;
    onUpdate: ReturnType<typeof useReminderMutate>['onUpdate'];
    label: string;
    disabled?: boolean;
}

export default function ReminderCheckbox({ reminder, onUpdate, label, disabled }: ReminderCheckboxProps) {
    const [pendingCompleted, setPendingCompleted] = useState<boolean>();
    const toggleComplete = async () => {
        setPendingCompleted(!reminder.completed);
        await onUpdate(reminder.id, String(reminder.noteId), { completed: !reminder.completed });
        setPendingCompleted(undefined);
    };

    return (
        <Checkbox
            checked={pendingCompleted ?? reminder.completed}
            disabled={disabled || pendingCompleted !== undefined}
            aria-busy={pendingCompleted !== undefined || undefined}
            onChange={() => void toggleComplete()}
            size="sm"
            className="min-h-6 min-w-6 shrink-0 max-[999px]:min-h-10 max-[999px]:min-w-10"
            aria-label={label}
        />
    );
}
