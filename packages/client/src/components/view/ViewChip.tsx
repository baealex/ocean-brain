import classNames from 'classnames';
import type { HTMLAttributes, ReactNode } from 'react';

type ViewChipSize = 'compact' | 'regular';

interface ViewChipProps extends HTMLAttributes<HTMLSpanElement> {
    children: ReactNode;
    contentClassName?: string;
    size?: ViewChipSize;
    truncateContent?: boolean;
}

const sizeClassNames: Record<ViewChipSize, string> = {
    compact: 'min-h-[22px]',
    regular: 'min-h-7',
};

export default function ViewChip({
    children,
    className,
    contentClassName,
    size = 'regular',
    truncateContent = true,
    ...props
}: ViewChipProps) {
    return (
        <span
            className={classNames(
                'soft-chip min-w-0 overflow-hidden whitespace-nowrap',
                sizeClassNames[size],
                className,
            )}
            {...props}
        >
            {truncateContent ? (
                <span className={classNames('min-w-0 truncate', contentClassName)}>{children}</span>
            ) : (
                children
            )}
        </span>
    );
}
