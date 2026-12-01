import classNames from 'classnames';
import dayjs from 'dayjs';

import { isReminderOverdue } from '~/components/reminder/reminder-time';
import type { Reminder } from '~/models/reminder.model';
import { priorityColors } from '~/modules/color';
import { CalendarEntryCard } from './CalendarEntryCard';

interface Props {
    reminder: Reminder;
}

const PRIORITY_LABELS: Record<string, string> = {
    high: 'High',
    medium: 'Medium',
    low: 'Low',
};

export const ReminderCard = ({ reminder }: Props) => {
    const reminderTime = Number(reminder.reminderDate);
    const priority = reminder.priority || 'low';
    const isOverdue = !reminder.completed && isReminderOverdue(reminderTime);

    return (
        <CalendarEntryCard
            params={{ id: String(reminder.note?.id ?? reminder.noteId) }}
            header={
                <span
                    aria-hidden="true"
                    className={classNames('size-1.5 rounded-full', priorityColors[priority] ?? priorityColors.low)}
                />
            }
            title={reminder.content || reminder.note?.title || 'No title'}
            titleClassName={reminder.completed ? 'line-through' : ''}
            isCompleted={reminder.completed}
            time={dayjs(reminderTime).format('HH:mm')}
            meta={
                <span className="inline-flex flex-wrap items-center gap-x-1.5">
                    <span className="inline-flex items-center gap-1">
                        <span>{PRIORITY_LABELS[priority] ?? PRIORITY_LABELS.low}</span>
                        <span className="sr-only"> priority</span>
                    </span>
                    {reminder.completed || isOverdue ? (
                        <span>
                            <span aria-hidden="true">· </span>
                            {reminder.completed ? 'Completed' : 'Overdue'}
                        </span>
                    ) : null}
                </span>
            }
        />
    );
};
