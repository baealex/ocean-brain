import classNames from 'classnames';
import { forwardRef } from 'react';

import { Text } from '../Text';

interface EmptyProps extends React.HTMLAttributes<HTMLDivElement> {
    title?: string;
    description?: string;
}

const Empty = forwardRef<HTMLDivElement, EmptyProps>(
    ({ title, description, children, className = '', ...props }, ref) => {
        return (
            <div
                ref={ref}
                className={classNames(
                    'flex flex-col items-center justify-center text-center',
                    'min-h-52',
                    'rounded-lg bg-surface',
                    'p-6',
                    className,
                )}
                {...props}
            >
                {title && (
                    <Text as="h3" variant="heading" weight="bold" className="mb-2">
                        {title}
                    </Text>
                )}
                {description && (
                    <Text as="p" variant="meta" weight="medium" tone="tertiary" className="max-w-[400px]">
                        {description}
                    </Text>
                )}
                {children}
            </div>
        );
    },
);

Empty.displayName = 'Empty';

export default Empty;
