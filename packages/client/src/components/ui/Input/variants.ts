import { cva } from 'class-variance-authority';

export const inputVariants = cva(
    [
        'w-full',
        'border',
        'text-fg-default',
        'placeholder:text-fg-placeholder',
        'transition-colors',
        'outline-none',
        'focus-ring-soft',
        'disabled:cursor-not-allowed',
        'disabled:opacity-50',
    ],
    {
        variants: {
            variant: {
                default: ['border-border-control', 'bg-elevated'],
                soft: ['border-border-secondary', 'bg-elevated', 'hover:bg-hover-subtle'],
                ghost: ['border-transparent', 'bg-subtle', 'hover:bg-hover-subtle'],
                quiet: ['border-transparent', 'bg-transparent', 'hover:bg-hover-subtle', 'focus:bg-elevated'],
                raised: ['border-border-subtle', 'bg-elevated', 'hover:border-border-secondary'],
                error: ['border-border-error', 'bg-accent-soft-danger/40'],
            },
            size: {
                sm: 'h-8 max-[999px]:min-h-10 px-3 text-sm rounded-md',
                md: 'h-10 px-3 text-sm rounded-md',
                lg: 'h-11 px-4 text-base rounded-md',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'md',
        },
    },
);
