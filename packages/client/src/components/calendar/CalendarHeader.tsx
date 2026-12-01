import * as Popover from '@radix-ui/react-popover';
import { useRef, useState } from 'react';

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

const mobileBoundary = 'max-[641px]:bg-elevated max-[641px]:shadow-(--surface-shadow)';

export const CalendarHeader = ({ month, year, type, onPrevMonth, onNextMonth, onToday, onTypeChange }: Props) => {
    const [isDateOpen, setIsDateOpen] = useState(false);
    const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const dateLabel = DATE_OPTIONS.find((option) => option.value === type)?.label;

    return (
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 min-[641px]:flex min-[641px]:flex-wrap min-[641px]:gap-y-3">
            <Text as="h1" variant="display" weight="bold" tracking="tighter" className="flex items-baseline gap-2">
                {MONTHS[month - 1]} <span className="text-heading font-normal text-fg-secondary">{year}</span>
            </Text>
            <CalendarMonthNavigation
                className="col-start-2 row-start-1 min-[641px]:order-3"
                onPrevMonth={onPrevMonth}
                onNextMonth={onNextMonth}
            />
            <div className="col-span-2 row-start-2 flex items-center gap-2 min-[641px]:order-2 min-[641px]:ml-auto">
                <Button
                    type="button"
                    variant="ghost"
                    size="toolbar"
                    className={`min-[641px]:order-2 ${mobileBoundary}`}
                    onClick={onToday}
                >
                    Today
                </Button>
                <Popover.Root open={isDateOpen} onOpenChange={setIsDateOpen}>
                    <Popover.Trigger asChild>
                        <Button
                            variant="ghost"
                            size="toolbar"
                            className={mobileBoundary}
                            aria-label={`Note date: ${dateLabel}`}
                        >
                            <span>{dateLabel}</span>
                            <Icon.ChevronDown size={14} aria-hidden="true" />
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
