import { Link } from '@tanstack/react-router';
import dayjs from 'dayjs';

import { Dropdown } from '~/components/shared';
import { Checkbox, MoreButton, Text } from '~/components/ui';
import type { Reminder } from '~/models/reminder.model';
import { priorityColors } from '~/modules/color';
import { NOTE_ROUTE } from '~/modules/url';
import { formatReminderTimeRemaining, isReminderOverdue } from './reminder-time';

interface ReminderCardProps {
    reminder: Reminder;
    onUpdate: (id: string, noteId: string, data: { completed?: boolean }) => void;
    onDelete: (id: string, noteId: string) => void;
    onEdit?: (reminder: Reminder) => void;
}

export default function ReminderCard({ reminder, onUpdate, onDelete, onEdit }: ReminderCardProps) {
    const formatReminderDate = (dateString: string) => {
        const date = dayjs(Number(dateString));
        const now = dayjs();

        if (date.isSame(now, 'day')) {
            return `Today at ${date.format('HH:mm')}`;
        } else if (date.isSame(now.add(1, 'day'), 'day')) {
            return `Tomorrow at ${date.format('HH:mm')}`;
        } else {
            return date.format('YYYY-MM-DD HH:mm');
        }
    };

    const reminderTime = Number(reminder.reminderDate);
    const isOverdue = !reminder.completed && isReminderOverdue(reminderTime);
    const timeRemaining = reminder.completed ? 'Completed' : formatReminderTimeRemaining(reminderTime);
    const priority = reminder.priority || 'low';
    const priorityLabel = priority === 'high' ? 'High' : priority === 'medium' ? 'Medium' : 'Low';
    const priorityToneClassName = priorityColors[priority];
    const noteId = reminder.noteId.toString();
    const detailTone = isOverdue ? 'error' : 'tertiary';
    const reminderContent = reminder.content?.trim();
    const primaryText = reminderContent || reminder.note?.title || 'Untitled reminder';
    const noteTitle = reminder.note?.title || 'Untitled note';
    const reminderDateText = formatReminderDate(reminder.reminderDate);
    const managementActions = [
        ...(!reminder.completed && onEdit
            ? [
                  {
                      name: 'Edit',
                      onClick: () => onEdit(reminder),
                  },
              ]
            : []),
        ...(reminder.completed
            ? [
                  {
                      name: 'Reopen',
                      onClick: () => onUpdate(reminder.id, noteId, { completed: false }),
                  },
              ]
            : []),
    ];
    const actionItems = [
        ...managementActions,
        ...(managementActions.length > 0 ? [{ type: 'separator' as const, key: 'destructive-actions' }] : []),
        {
            name: 'Delete',
            onClick: () => onDelete(reminder.id, noteId),
        },
    ];

    return (
        <article className="surface-base grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 px-5 py-4 max-[540px]:p-4">
            <Checkbox
                checked={reminder.completed}
                onChange={() => onUpdate(reminder.id, noteId, { completed: !reminder.completed })}
                size="sm"
                className="min-h-6 min-w-6 max-[999px]:min-h-10 max-[999px]:min-w-10"
                aria-label={`${reminder.completed ? 'Reopen' : 'Complete'} reminder: ${primaryText}`}
            />
            <div className="min-w-0">
                <Text
                    as="p"
                    variant="body"
                    weight="bold"
                    className={reminder.completed ? 'break-words line-through' : 'break-words'}
                >
                    {!reminderContent && reminder.note ? (
                        <Link
                            to={NOTE_ROUTE}
                            params={{ id: String(reminder.note.id) }}
                            className="focus-ring-soft rounded-sm outline-none hover:text-accent-primary hover:underline"
                        >
                            {primaryText}
                        </Link>
                    ) : (
                        primaryText
                    )}
                </Text>
                <Text as="div" variant="meta" tone="secondary" className="mt-1">
                    <Link
                        to={NOTE_ROUTE}
                        params={{ id: String(reminder.note?.id ?? reminder.noteId) }}
                        className="focus-ring-soft inline-flex max-w-full items-center rounded-sm outline-none max-[999px]:min-h-10 hover:text-fg-default hover:underline"
                    >
                        <span className="truncate">{noteTitle}</span>
                    </Link>
                </Text>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-fg-tertiary">
                    <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${priorityToneClassName}`} />
                        {priorityLabel}
                        <span className="sr-only">{' priority'}</span>
                    </span>
                    <time dateTime={new Date(reminderTime).toISOString()} className="whitespace-nowrap">
                        {reminderDateText}
                    </time>
                    <Text as="span" variant="meta" tone={detailTone} className="whitespace-nowrap">
                        {timeRemaining}
                    </Text>
                </div>
            </div>

            <div className="flex items-center justify-end">
                <Dropdown button={<MoreButton label="Reminder actions" size="sm" />} items={actionItems} />
            </div>
        </article>
    );
}
