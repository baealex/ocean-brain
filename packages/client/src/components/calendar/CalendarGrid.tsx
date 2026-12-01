import type { ReactNode } from 'react';
import { Text } from '~/components/ui';

const DAYS_OF_WEEK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

interface CalendarGridProps {
    variant?: 'default' | 'quiet';
    children: ReactNode;
    isLoading: boolean;
    className?: string;
    ariaLabel?: string;
}

export const CalendarGrid = ({
    children,
    variant = 'default',
    isLoading,
    className = '',
    ariaLabel = 'Month overview',
}: CalendarGridProps) => (
    <section aria-label={ariaLabel} aria-busy={isLoading} className={`min-w-0 ${className}`}>
        <div className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="min-w-[17.5rem]">
                <div className="grid grid-cols-7 gap-px">
                    {DAYS_OF_WEEK.map((day, index) => (
                        <Text
                            key={day}
                            as="div"
                            variant="label"
                            weight="semibold"
                            tracking="wider"
                            transform="uppercase"
                            tone={variant === 'quiet' ? 'tertiary' : index === 0 ? 'weekend' : 'secondary'}
                            className="py-3 text-center"
                        >
                            <span aria-hidden="true" className="sm:hidden">
                                {day.slice(0, 1)}
                            </span>
                            <span className="hidden sm:inline">{day}</span>
                        </Text>
                    ))}
                </div>

                <div
                    className={
                        variant === 'quiet'
                            ? 'grid grid-cols-7 gap-px overflow-hidden border-t border-border-subtle bg-border-subtle'
                            : 'grid grid-cols-7 gap-1 sm:gap-1.5'
                    }
                >
                    {children}
                </div>
            </div>
        </div>
    </section>
);
