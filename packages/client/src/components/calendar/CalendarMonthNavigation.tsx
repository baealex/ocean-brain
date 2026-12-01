import classNames from 'classnames';

import * as Icon from '~/components/icon';
import { Button } from '~/components/ui';

interface CalendarMonthNavigationProps {
    variant?: 'default' | 'raised';
    className?: string;
    onPrevMonth: () => void;
    onNextMonth: () => void;
    onToday: () => void;
}

export const CalendarMonthNavigation = ({
    className,
    variant = 'default',
    onPrevMonth,
    onNextMonth,
    onToday,
}: CalendarMonthNavigationProps) => (
    <div
        className={classNames('flex shrink-0 items-center gap-1', className)}
        role="group"
        aria-label="Month navigation"
    >
        <Button
            type="button"
            variant={variant === 'raised' ? 'raised' : 'ghost'}
            size="icon"
            className={variant === 'default' ? 'min-h-10 min-w-10 sm:min-h-9 sm:min-w-9' : 'min-h-11 min-w-11'}
            aria-label="Previous month"
            onClick={onPrevMonth}
        >
            <Icon.ChevronLeft width={18} height={18} />
        </Button>
        <Button
            type="button"
            variant={variant === 'raised' ? 'raised' : 'subtle'}
            size={variant === 'raised' ? 'lg' : 'sm'}
            className={variant === 'default' ? 'min-h-10 sm:min-h-8' : undefined}
            onClick={onToday}
        >
            Today
        </Button>
        <Button
            type="button"
            variant={variant === 'raised' ? 'raised' : 'ghost'}
            size="icon"
            className={variant === 'default' ? 'min-h-10 min-w-10 sm:min-h-9 sm:min-w-9' : 'min-h-11 min-w-11'}
            aria-label="Next month"
            onClick={onNextMonth}
        >
            <Icon.ChevronRight width={18} height={18} />
        </Button>
    </div>
);
