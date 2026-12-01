import type { ReactNode } from 'react';
import { Text } from '~/components/ui';

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface CalendarGridProps {
    children: ReactNode;
    isLoading: boolean;
    className?: string;
    ariaLabel?: string;
}

export const CalendarGrid = ({
    children,
    isLoading,
    className = '',
    ariaLabel = 'Month overview',
}: CalendarGridProps) => (
    <section aria-label={ariaLabel} aria-busy={isLoading} className={`min-w-0 ${className}`}>
        <div className="overflow-x-auto overscroll-x-contain p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="min-w-[17.5rem]">
                <div className="grid grid-cols-7 lg:gap-x-1">
                    {DAYS_OF_WEEK.map((day) => (
                        <Text
                            key={day}
                            as="div"
                            variant="label"
                            tone="tertiary"
                            className="px-2 py-3 text-center min-[641px]:px-3 min-[641px]:text-left"
                        >
                            {day}
                        </Text>
                    ))}
                </div>

                <div className="grid grid-cols-7 min-[641px]:gap-y-2 lg:gap-x-1">{children}</div>
            </div>
        </div>
    </section>
);
