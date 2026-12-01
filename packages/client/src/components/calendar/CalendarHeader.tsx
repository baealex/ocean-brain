import * as Popover from '@radix-ui/react-popover';
import { useId, useRef, useState } from 'react';

import * as Icon from '~/components/icon';
import { Button, Text } from '~/components/ui';
import { CalendarMonthNavigation } from './CalendarMonthNavigation';
import type { CalendarDisplayType } from './types';

const MONTHS = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];
const DATE_OPTIONS = [
    { value: 'create', label: 'Created' },
    { value: 'update', label: 'Last updated' },
] as const;

interface Props {
    month: number;
    year: number;
    type: CalendarDisplayType;
    onPrevMonth: () => void;
    onNextMonth: () => void;
    onToday: () => void;
    onTypeChange: (type: CalendarDisplayType) => void;
}

export const CalendarHeader = ({ month, year, type, onPrevMonth, onNextMonth, onToday, onTypeChange }: Props) => {
    const [isDateOpen, setIsDateOpen] = useState(false);
    const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const dateValueId = useId();
    const dateLabel = DATE_OPTIONS.find((option) => option.value === type)?.label;

    return (
        <header className="flex flex-wrap items-baseline gap-x-3 gap-y-3">
            <Text as="h1" variant="display" weight="bold" tracking="tighter">
                {MONTHS[month - 1]} {year}
            </Text>
            <CalendarMonthNavigation
                variant="raised"
                onPrevMonth={onPrevMonth}
                onNextMonth={onNextMonth}
                onToday={onToday}
            />
            <div className="ml-auto">
                <Popover.Root open={isDateOpen} onOpenChange={setIsDateOpen}>
                    <Popover.Trigger asChild>
                        <Button
                            variant="raised"
                            size="icon"
                            className="min-h-11 min-w-11 sm:w-auto sm:px-5"
                            aria-label="Note date"
                            aria-describedby={dateValueId}
                        >
                            <Icon.Calendar size={16} aria-hidden="true" />
                            <span className="sr-only sm:not-sr-only">Date</span>
                            <Text
                                id={dateValueId}
                                as="span"
                                variant="meta"
                                tone="tertiary"
                                className="sr-only sm:not-sr-only"
                            >
                                {dateLabel}
                            </Text>
                            <Icon.ChevronDown size={14} aria-hidden="true" className="hidden sm:block" />
                        </Button>
                    </Popover.Trigger>
                    <Popover.Portal>
                        <Popover.Content
                            aria-label="Note date"
                            align="end"
                            sideOffset={8}
                            collisionPadding={12}
                            className="surface-floating z-[1100] w-52 p-2"
                            onOpenAutoFocus={(event) => {
                                event.preventDefault();
                                optionRefs.current[DATE_OPTIONS.findIndex((option) => option.value === type)]?.focus();
                            }}
                        >
                            <div role="radiogroup" aria-label="Note date">
                                {DATE_OPTIONS.map((option, index) => (
                                    <button
                                        key={option.value}
                                        ref={(element) => {
                                            optionRefs.current[index] = element;
                                        }}
                                        type="button"
                                        role="radio"
                                        aria-checked={type === option.value}
                                        tabIndex={type === option.value ? 0 : -1}
                                        className={`focus-ring-soft flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-meta ${
                                            type === option.value
                                                ? 'bg-accent-soft-primary text-accent-primary'
                                                : 'text-fg-secondary hover:bg-hover-subtle'
                                        }`}
                                        onClick={() => {
                                            onTypeChange(option.value);
                                            setIsDateOpen(false);
                                        }}
                                        onKeyDown={(event) => {
                                            const direction = ['ArrowDown', 'ArrowRight'].includes(event.key)
                                                ? 1
                                                : ['ArrowUp', 'ArrowLeft'].includes(event.key)
                                                  ? -1
                                                  : 0;
                                            if (direction || event.key === 'Home' || event.key === 'End') {
                                                event.preventDefault();
                                                const nextIndex =
                                                    event.key === 'Home'
                                                        ? 0
                                                        : event.key === 'End'
                                                          ? DATE_OPTIONS.length - 1
                                                          : (index + direction + DATE_OPTIONS.length) %
                                                            DATE_OPTIONS.length;
                                                onTypeChange(DATE_OPTIONS[nextIndex].value);
                                                optionRefs.current[nextIndex]?.focus();
                                            }
                                        }}
                                    >
                                        {option.label}
                                    </button>
                                ))}
                            </div>
                        </Popover.Content>
                    </Popover.Portal>
                </Popover.Root>
            </div>
        </header>
    );
};
