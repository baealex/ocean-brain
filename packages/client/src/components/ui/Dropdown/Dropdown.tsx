import * as DropdownMenuPrimitive from '@baejino/react-ui/dropdown-menu';
import classNames from 'classnames';
import { forwardRef, useId } from 'react';
import { Text } from '../Text';

const DropdownMenu = DropdownMenuPrimitive.Root;

const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

const DropdownMenuGroup = DropdownMenuPrimitive.Group;

const DropdownMenuPortal = DropdownMenuPrimitive.Portal;

const DropdownMenuSub = DropdownMenuPrimitive.Sub;

const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

const DropdownMenuSubTrigger = forwardRef<
    React.ComponentRef<typeof DropdownMenuPrimitive.SubTrigger>,
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubTrigger> & {
        inset?: boolean;
    }
>(({ className, inset, children, ...props }, ref) => (
    <DropdownMenuPrimitive.SubTrigger
        ref={ref}
        className={classNames(
            'flex',
            'cursor-default',
            'select-none',
            'max-[999px]:min-h-10',
            'items-center',
            'rounded-[10px]',
            'px-3',
            'py-2',
            'text-sm',
            'font-medium',
            'text-fg-secondary',
            'outline-none',
            'focus-ring-soft',
            'focus:bg-hover-subtle',
            'focus:text-fg-default',
            'data-[state=open]:bg-hover-subtle',
            'data-[state=open]:text-fg-default',
            inset && 'pl-8',
            className,
        )}
        {...props}
    >
        {children}
    </DropdownMenuPrimitive.SubTrigger>
));
DropdownMenuSubTrigger.displayName = DropdownMenuPrimitive.SubTrigger.displayName;

const DropdownMenuSubContent = forwardRef<
    React.ComponentRef<typeof DropdownMenuPrimitive.SubContent>,
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubContent>
>(({ className, ...props }, ref) => (
    <DropdownMenuPrimitive.SubContent
        ref={ref}
        className={classNames('z-50', 'min-w-[8rem]', 'overflow-hidden', 'surface-floating', 'p-1', className)}
        {...props}
    />
));
DropdownMenuSubContent.displayName = DropdownMenuPrimitive.SubContent.displayName;

const DropdownMenuContent = forwardRef<
    React.ComponentRef<typeof DropdownMenuPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => (
    <DropdownMenuPrimitive.Portal>
        <DropdownMenuPrimitive.Content
            ref={ref}
            sideOffset={sideOffset}
            className={classNames(
                'z-[1100]',
                'min-w-[10rem]',
                'overflow-hidden',
                'surface-floating',
                'p-1',
                'data-[state=open]:animate-fade-in',
                'data-[state=open]:animate-zoom-in',
                className,
            )}
            {...props}
        />
    </DropdownMenuPrimitive.Portal>
));
DropdownMenuContent.displayName = DropdownMenuPrimitive.Content.displayName;

const DropdownMenuItem = forwardRef<
    React.ComponentRef<typeof DropdownMenuPrimitive.Item>,
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & {
        inset?: boolean;
        tone?: 'default' | 'danger';
    }
>(({ className, inset, tone = 'default', ...props }, ref) => (
    <DropdownMenuPrimitive.Item
        ref={ref}
        className={classNames(
            'relative',
            'flex',
            'cursor-pointer',
            'select-none',
            'max-[999px]:min-h-10',
            'items-center',
            'px-3',
            'py-2',
            'text-sm',
            'font-medium',
            'outline-none',
            'focus-ring-soft',
            'transition-colors',
            'rounded-[10px]',
            'data-[disabled]:pointer-events-none',
            'data-[disabled]:opacity-50',
            tone === 'danger'
                ? [
                      'text-fg-error',
                      'focus:bg-accent-soft-danger',
                      'focus:text-fg-error',
                      'active:bg-accent-soft-danger-hover',
                  ]
                : ['text-fg-secondary', 'focus:bg-hover-subtle', 'focus:text-fg-default'],
            inset && 'pl-8',
            className,
        )}
        {...props}
    />
));
DropdownMenuItem.displayName = DropdownMenuPrimitive.Item.displayName;

const DropdownMenuCheckboxItem = forwardRef<
    React.ComponentRef<typeof DropdownMenuPrimitive.CheckboxItem>,
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>
>(({ className, children, checked, ...props }, ref) => (
    <DropdownMenuPrimitive.CheckboxItem
        ref={ref}
        className={classNames(
            'relative',
            'flex',
            'cursor-pointer',
            'select-none',
            'max-[999px]:min-h-10',
            'items-center',
            'rounded-[10px]',
            'py-2',
            'pl-8',
            'pr-3',
            'text-sm',
            'font-medium',
            'text-fg-secondary',
            'outline-none',
            'focus-ring-soft',
            'transition-colors',
            'focus:bg-hover-subtle',
            'focus:text-fg-default',
            'data-[disabled]:pointer-events-none',
            'data-[disabled]:opacity-50',
            className,
        )}
        checked={checked}
        {...props}
    >
        <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
            <DropdownMenuPrimitive.ItemIndicator>✓</DropdownMenuPrimitive.ItemIndicator>
        </span>
        {children}
    </DropdownMenuPrimitive.CheckboxItem>
));
DropdownMenuCheckboxItem.displayName = DropdownMenuPrimitive.CheckboxItem.displayName;

const DropdownMenuRadioItem = forwardRef<
    React.ComponentRef<typeof DropdownMenuPrimitive.RadioItem>,
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => (
    <DropdownMenuPrimitive.RadioItem
        ref={ref}
        className={classNames(
            'relative',
            'flex',
            'cursor-pointer',
            'select-none',
            'max-[999px]:min-h-10',
            'items-center',
            'rounded-[10px]',
            'py-2',
            'pl-8',
            'pr-3',
            'text-sm',
            'font-medium',
            'text-fg-secondary',
            'outline-none',
            'focus-ring-soft',
            'transition-colors',
            'focus:bg-hover-subtle',
            'focus:text-fg-default',
            'data-[disabled]:pointer-events-none',
            'data-[disabled]:opacity-50',
            className,
        )}
        {...props}
    >
        <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
            <DropdownMenuPrimitive.ItemIndicator>●</DropdownMenuPrimitive.ItemIndicator>
        </span>
        {children}
    </DropdownMenuPrimitive.RadioItem>
));
DropdownMenuRadioItem.displayName = DropdownMenuPrimitive.RadioItem.displayName;

const DropdownMenuLabel = forwardRef<
    React.ComponentRef<typeof DropdownMenuPrimitive.Label>,
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label> & {
        inset?: boolean;
    }
>(({ className, inset, ...props }, ref) => (
    <DropdownMenuPrimitive.Label
        ref={ref}
        className={classNames(
            'px-2',
            'py-1.5',
            'text-sm',
            'font-semibold',
            'text-fg-secondary',
            inset && 'pl-8',
            className,
        )}
        {...props}
    />
));
DropdownMenuLabel.displayName = DropdownMenuPrimitive.Label.displayName;

const DropdownMenuSeparator = forwardRef<
    React.ComponentRef<typeof DropdownMenuPrimitive.Separator>,
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>
>(({ className, ...props }, ref) => (
    <DropdownMenuPrimitive.Separator
        ref={ref}
        className={classNames('-mx-1', 'my-1', 'h-px', 'bg-divider', className)}
        {...props}
    />
));
DropdownMenuSeparator.displayName = DropdownMenuPrimitive.Separator.displayName;

const DropdownMenuShortcut = ({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) => {
    return <span className={classNames('ml-auto', 'text-xs', 'tracking-widest', 'opacity-60', className)} {...props} />;
};
DropdownMenuShortcut.displayName = 'DropdownMenuShortcut';

interface DropdownActionItem {
    type?: 'item';
    name: string;
    onClick: () => void;
    tone?: 'default' | 'danger';
}

interface DropdownProps {
    button: React.ReactElement;
    items: (
        | DropdownActionItem
        | {
              type: 'label';
              name: string;
              key?: string;
          }
        | {
              type: 'separator';
              key?: string;
          }
    )[];
}

const Dropdown = ({ button, items }: DropdownProps) => {
    const id = useId();

    const renderItem = (item: DropdownActionItem) => (
        <DropdownMenuItem key={item.name} tone={item.tone} onClick={item.onClick}>
            {item.name}
        </DropdownMenuItem>
    );

    const renderItems = () => {
        const renderedItems: React.ReactNode[] = [];

        for (let index = 0; index < items.length; index += 1) {
            const item = items[index];

            if (item.type === 'separator') {
                renderedItems.push(<DropdownMenuSeparator key={item.key ?? `separator-${index}`} />);
                continue;
            }

            if (item.type !== 'label') {
                renderedItems.push(renderItem(item));
                continue;
            }

            const labelId = `${id}-label-${index}`;
            const groupItems: DropdownActionItem[] = [];

            while (index + 1 < items.length) {
                const next = items[index + 1];
                if (next.type === 'separator' || next.type === 'label') break;
                groupItems.push(next);
                index += 1;
            }

            renderedItems.push(
                <DropdownMenuGroup key={item.key ?? labelId} aria-labelledby={labelId}>
                    <DropdownMenuLabel id={labelId} className="px-3">
                        <Text as="span" variant="label" weight="medium" tone="tertiary">
                            {item.name}
                        </Text>
                    </DropdownMenuLabel>
                    {groupItems.map(renderItem)}
                </DropdownMenuGroup>,
            );
        }

        return renderedItems;
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
            <DropdownMenuContent align="end">{renderItems()}</DropdownMenuContent>
        </DropdownMenu>
    );
};

export {
    Dropdown,
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuPortal,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuShortcut,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
};
