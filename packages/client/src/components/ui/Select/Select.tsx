import * as SelectPrimitive from '@baejino/react-ui/select';
import type { VariantProps } from 'class-variance-authority';
import { cva } from 'class-variance-authority';
import classNames from 'classnames';
import { forwardRef } from 'react';
import * as Icon from '~/components/icon';

const selectTriggerVariants = cva(
    [
        'inline-flex',
        'min-w-0',
        'max-w-full',
        'items-center',
        'justify-between',
        'gap-2',
        'border',
        'text-fg-default',
        'font-medium',
        'transition-colors',
        'outline-none',
        'focus-ring-soft',
        'disabled:cursor-not-allowed',
        'disabled:opacity-50',
        'cursor-pointer',
        'whitespace-nowrap',
    ],
    {
        variants: {
            variant: {
                default: ['border-border-control', 'bg-elevated'],
                raised: [
                    'border-border-subtle',
                    'bg-elevated',
                    'hover:border-border-secondary',
                    'max-[999px]:min-h-10',
                ],
                soft: ['border-border-secondary', 'bg-elevated', 'hover:bg-hover-subtle'],
                ghost: ['border-transparent', 'bg-subtle', 'hover:bg-hover-subtle'],
                quiet: [
                    'border-transparent',
                    'bg-transparent',
                    'hover:bg-hover-subtle',
                    'data-[state=open]:bg-hover-subtle',
                    'min-[1000px]:[&>span:last-child]:opacity-0',
                    'min-[1000px]:hover:[&>span:last-child]:opacity-100',
                    'min-[1000px]:focus-visible:[&>span:last-child]:opacity-100',
                ],
            },
            size: {
                sm: 'h-8 px-3 text-sm rounded-[12px]',
                md: 'h-9 px-3 text-sm rounded-[14px]',
                lg: 'h-11 px-4 text-base rounded-[16px]',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'md',
        },
    },
);

export interface SelectProps extends VariantProps<typeof selectTriggerVariants> {
    id?: string;
    value?: string;
    defaultValue?: string;
    defaultOpen?: boolean;
    onValueChange?: (value: string) => void;
    placeholder?: string;
    ariaLabel?: string;
    'aria-labelledby'?: string;
    'aria-describedby'?: string;
    className?: string;
    children: React.ReactNode;
    disabled?: boolean;
}

const Select = ({
    id,
    value,
    defaultValue,
    defaultOpen,
    onValueChange,
    placeholder,
    ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    variant,
    size,
    className,
    children,
    disabled,
}: SelectProps) => {
    return (
        <SelectPrimitive.Root
            value={value}
            defaultValue={defaultValue}
            defaultOpen={defaultOpen}
            onValueChange={onValueChange}
            disabled={disabled}
        >
            <SelectPrimitive.Trigger
                id={id}
                aria-label={ariaLabel}
                aria-labelledby={ariaLabelledBy}
                aria-describedby={ariaDescribedBy}
                className={selectTriggerVariants({
                    variant,
                    size,
                    className,
                })}
            >
                <span className="min-w-0 flex-1 truncate text-left">
                    <SelectPrimitive.Value placeholder={placeholder} />
                </span>
                <SelectPrimitive.Icon className="shrink-0">
                    <Icon.ChevronDown className="w-3.5 h-3.5 opacity-60" />
                </SelectPrimitive.Icon>
            </SelectPrimitive.Trigger>
            <SelectPrimitive.Portal>
                <SelectContent>
                    <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
                </SelectContent>
            </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
    );
};

const SelectContent = forwardRef<
    React.ComponentRef<typeof SelectPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, ...props }, ref) => (
    <SelectPrimitive.Content
        ref={ref}
        position="popper"
        sideOffset={4}
        className={classNames(
            'z-[1100]',
            'min-w-[var(--radix-select-trigger-width)]',
            'overflow-hidden',
            'surface-floating',
            'data-[state=open]:animate-fade-in',
            'data-[state=open]:animate-zoom-in',
            className,
        )}
        {...props}
    >
        {children}
    </SelectPrimitive.Content>
));
SelectContent.displayName = 'SelectContent';

const SelectItem = forwardRef<
    React.ComponentRef<typeof SelectPrimitive.Item>,
    React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
    <SelectPrimitive.Item
        ref={ref}
        className={classNames(
            'relative',
            'flex',
            'items-center',
            'cursor-pointer',
            'select-none',
            'px-3',
            'py-2',
            'text-sm',
            'font-medium',
            'text-fg-secondary',
            'outline-none',
            'focus-ring-soft',
            'transition-colors',
            'rounded-[10px]',
            'data-[highlighted]:bg-hover-subtle',
            'data-[highlighted]:text-fg-default',
            'data-[disabled]:pointer-events-none',
            'data-[disabled]:opacity-50',
            className,
        )}
        {...props}
    >
        <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
));
SelectItem.displayName = 'SelectItem';

Select.displayName = 'Select';

export { Select, SelectItem };
