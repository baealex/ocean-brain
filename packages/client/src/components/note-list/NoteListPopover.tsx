import * as Popover from '@radix-ui/react-popover';
import type { ReactElement, ReactNode } from 'react';

interface Props {
    label: string;
    trigger: ReactElement;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: ReactNode;
}

export default function NoteListPopover({ label, trigger, open, onOpenChange, children }: Props) {
    return (
        <Popover.Root open={open} onOpenChange={onOpenChange}>
            <Popover.Trigger asChild>{trigger}</Popover.Trigger>
            <Popover.Portal>
                <Popover.Content
                    aria-label={label}
                    align="end"
                    sideOffset={8}
                    collisionPadding={12}
                    className="surface-floating z-[1100] max-h-[var(--radix-popover-content-available-height)] w-[22rem] max-w-[var(--radix-popover-content-available-width)] overflow-y-auto p-3.5"
                >
                    {children}
                </Popover.Content>
            </Popover.Portal>
        </Popover.Root>
    );
}
