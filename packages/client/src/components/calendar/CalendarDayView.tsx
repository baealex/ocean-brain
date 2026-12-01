import classNames from 'classnames';

import { priorityColors } from '~/modules/color';
import type { CalendarDayPreviewItem } from './types';

interface CalendarDayViewProps {
    day: number;
    dateLabel: string;
    cellClassName: string;
    dayNumberClassName: string;
    isCurrentMonth: boolean;
    isToday: boolean;
    isSelected: boolean;
    noteCount: number;
    reminderCount: number;
    reminderPriority?: string;
    previewItems: CalendarDayPreviewItem[];
    overflowCount: number;
    density?: 'comfortable' | 'compact';
    showReminderSummary?: boolean;
    adjacentMonthLabel?: string;
    onSelect: () => void;
}

const itemLabel = (count: number, singular: string) => `${count} ${count === 1 ? singular : `${singular}s`}`;

export const CalendarDayView = ({
    day,
    dateLabel,
    cellClassName,
    dayNumberClassName,
    isCurrentMonth,
    isToday,
    isSelected,
    noteCount,
    reminderCount,
    reminderPriority = 'low',
    previewItems,
    overflowCount,
    density = 'comfortable',
    showReminderSummary = true,
    adjacentMonthLabel,
    onSelect,
}: CalendarDayViewProps) => {
    const totalCount = noteCount + reminderCount;
    const opensAdjacentMonth = !isCurrentMonth && Boolean(adjacentMonthLabel);
    const countLabel = showReminderSummary
        ? `${itemLabel(noteCount, 'note')}, ${itemLabel(reminderCount, 'reminder')}`
        : itemLabel(noteCount, 'note');
    const accessibleLabel = [dateLabel, opensAdjacentMonth ? adjacentMonthLabel : undefined, countLabel]
        .filter(Boolean)
        .join(', ');
    const densityClassName = density === 'compact' ? 'min-[641px]:min-h-20' : 'min-[641px]:min-h-24';

    return (
        <button
            type="button"
            disabled={!isCurrentMonth && !opensAdjacentMonth}
            aria-label={accessibleLabel}
            aria-pressed={isCurrentMonth ? isSelected : undefined}
            aria-current={isCurrentMonth && isToday ? 'date' : undefined}
            onClick={onSelect}
            className={classNames(
                'focus-ring-soft relative flex min-h-[52px] min-w-0 flex-col rounded-md p-1 text-left outline-none transition-colors focus-visible:z-10 min-[641px]:p-2 min-[1024px]:min-h-28',
                densityClassName,
                cellClassName,
            )}
        >
            <span
                className={classNames(
                    'flex size-8 shrink-0 items-center justify-center self-center rounded-full text-[13px] leading-none tabular-nums min-[641px]:size-6 min-[641px]:self-start',
                    dayNumberClassName,
                )}
            >
                {day}
            </span>

            {isCurrentMonth && totalCount > 0 ? (
                <div aria-hidden="true" className="mt-1 w-full min-w-0">
                    <div className="flex justify-center gap-1 min-[641px]:hidden">
                        {previewItems.slice(0, 3).map((item) => (
                            <span
                                key={item.key}
                                data-day-dot
                                className={classNames(
                                    'size-[5px] shrink-0 rounded-full',
                                    item.type === 'note'
                                        ? 'bg-accent-primary'
                                        : item.isCompleted
                                          ? 'bg-fg-tertiary'
                                          : (priorityColors[item.priority ?? 'low'] ?? priorityColors.low),
                                )}
                            />
                        ))}
                    </div>
                    <div className="hidden flex-col items-start gap-0.5 pl-1 text-[13px] leading-4 text-fg-secondary tabular-nums min-[641px]:flex min-[1024px]:hidden">
                        {noteCount > 0 ? (
                            <span className="inline-flex items-center gap-1.5">
                                <span className="size-1.5 shrink-0 rounded-full bg-accent-primary" />
                                {noteCount}
                            </span>
                        ) : null}
                        {showReminderSummary && reminderCount > 0 ? (
                            <span className="inline-flex items-center gap-1.5">
                                <span
                                    className={classNames(
                                        'size-1.5 shrink-0 rounded-full',
                                        priorityColors[reminderPriority] ?? priorityColors.low,
                                    )}
                                />
                                {reminderCount}
                            </span>
                        ) : null}
                    </div>

                    <div className="hidden flex-col min-[1024px]:flex">
                        {previewItems.map((item) => (
                            <span
                                key={item.key}
                                className="flex min-w-0 items-center gap-1.5 text-[13px] leading-[18px]"
                            >
                                <span
                                    className={classNames(
                                        'size-1.5 shrink-0 rounded-full',
                                        item.type === 'note'
                                            ? 'bg-accent-primary'
                                            : (priorityColors[item.priority ?? 'low'] ?? priorityColors.low),
                                    )}
                                />
                                <span
                                    className={classNames(
                                        'min-w-0 truncate',
                                        item.isCompleted ? 'text-fg-tertiary line-through' : 'text-fg-secondary',
                                    )}
                                >
                                    {item.title}
                                </span>
                            </span>
                        ))}
                        {overflowCount > 0 ? (
                            <span className="pl-3 text-label leading-4 text-fg-tertiary">+{overflowCount} more</span>
                        ) : null}
                    </div>
                </div>
            ) : null}
        </button>
    );
};
