import * as Popover from '@radix-ui/react-popover';
import { useId, useRef, useState } from 'react';
import * as Icon from '~/components/icon';
import { Button } from '~/components/ui';
import type { ReminderRouteSearch } from '~/modules/route-search';

const PRIORITIES = [
    { value: 'all', label: 'All', name: 'All priorities' },
    { value: 'high', label: 'High', name: 'High priority' },
    { value: 'medium', label: 'Medium', name: 'Medium priority' },
    { value: 'low', label: 'Low', name: 'Low priority' },
] as const;

interface Props {
    status: ReminderRouteSearch['status'];
    priority: ReminderRouteSearch['priority'];
    onStatusChange: (status: ReminderRouteSearch['status']) => void;
    onPriorityChange: (priority: ReminderRouteSearch['priority']) => void;
}

export default function ReminderToolbar({ status, priority, onStatusChange, onPriorityChange }: Props) {
    const statusName = useId();
    const priorityName = useId();
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const optionsRef = useRef<HTMLDivElement>(null);
    const pointerSelectionRef = useRef(false);
    const clearPriority = () => {
        onPriorityChange('all');
        triggerRef.current?.focus();
    };
    const selectedPriority = PRIORITIES.find((option) => option.value === priority);

    return (
        <section aria-label="Reminder controls" className="flex flex-col items-start gap-3">
            <div className="filter-toolbar">
                <div
                    role="radiogroup"
                    aria-label="Reminder status"
                    className="inline-flex h-11 shrink-0 rounded-md bg-muted"
                >
                    {(['open', 'completed'] as const).map((value) => (
                        <label key={value} className="min-w-10 cursor-pointer max-[540px]:flex-1">
                            <input
                                type="radio"
                                name={statusName}
                                value={value}
                                checked={status === value}
                                onChange={() => onStatusChange(value)}
                                className="peer sr-only"
                            />
                            <span className="flex h-11 items-center justify-center whitespace-nowrap rounded-md px-4 text-meta text-fg-secondary transition-colors hover:text-fg-default peer-checked:bg-accent-soft-primary peer-checked:font-bold peer-checked:text-accent-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-border-focus">
                                {value === 'open' ? 'Open' : 'Completed'}
                            </span>
                        </label>
                    ))}
                </div>
                <Popover.Root open={open} onOpenChange={setOpen}>
                    <Popover.Trigger asChild>
                        <Button
                            ref={triggerRef}
                            variant="raised"
                            aria-label="Filter reminders by priority"
                            title="Priority"
                            className="group min-h-11 max-[540px]:size-11 max-[540px]:p-0 aria-expanded:bg-accent-soft-primary aria-expanded:text-accent-primary"
                        >
                            <Icon.Filter className="size-4 shrink-0" aria-hidden="true" />
                            <span className="max-[540px]:sr-only">Priority</span>
                            <Icon.ChevronDown
                                className="size-3 shrink-0 text-fg-tertiary max-[540px]:hidden group-aria-expanded:rotate-180"
                                aria-hidden="true"
                            />
                        </Button>
                    </Popover.Trigger>
                    <Popover.Portal>
                        <Popover.Content
                            aria-label="Reminder priority"
                            align="end"
                            sideOffset={8}
                            collisionPadding={12}
                            className="surface-floating z-[1100] w-48 max-w-[var(--radix-popover-content-available-width)] p-2"
                            onOpenAutoFocus={(event) => {
                                event.preventDefault();
                                optionsRef.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
                            }}
                        >
                            <div ref={optionsRef} role="radiogroup" aria-label="Priority">
                                {PRIORITIES.map((option) => (
                                    <label
                                        key={option.value}
                                        className="block cursor-pointer"
                                        onPointerDown={() => {
                                            pointerSelectionRef.current = true;
                                        }}
                                    >
                                        <input
                                            type="radio"
                                            name={priorityName}
                                            value={option.value}
                                            checked={priority === option.value}
                                            aria-label={option.name}
                                            className="peer sr-only"
                                            onChange={() => {
                                                onPriorityChange(option.value);
                                                if (pointerSelectionRef.current) setOpen(false);
                                            }}
                                            onKeyDown={(event) => {
                                                pointerSelectionRef.current = false;
                                                if (event.key === 'Enter') setOpen(false);
                                            }}
                                        />
                                        <span className="flex min-h-11 items-center rounded-sm px-3 text-meta text-fg-secondary hover:bg-hover-subtle peer-checked:bg-accent-soft-primary peer-checked:font-bold peer-checked:text-accent-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-border-focus">
                                            {option.label}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </Popover.Content>
                    </Popover.Portal>
                </Popover.Root>
            </div>
            {priority !== 'all' && (
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex min-h-8 items-center gap-1 rounded-sm bg-accent-soft-primary pl-2.5 pr-1 text-label text-accent-primary">
                        Priority: {selectedPriority?.label}
                        <button
                            type="button"
                            aria-label={`Remove filter ${selectedPriority?.name}`}
                            className="focus-ring-soft inline-flex size-6 shrink-0 items-center justify-center rounded-full outline-none max-[999px]:size-10 hover:bg-hover"
                            onClick={clearPriority}
                        >
                            <Icon.Close className="size-3" aria-hidden="true" />
                        </button>
                    </span>
                    <Button variant="soft" size="sm" onClick={clearPriority}>
                        Clear filters
                    </Button>
                </div>
            )}
        </section>
    );
}
