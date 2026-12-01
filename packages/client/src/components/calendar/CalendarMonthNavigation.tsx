import classNames from 'classnames';

import * as Icon from '~/components/icon';
import { Button } from '~/components/ui';

interface CalendarMonthNavigationProps {
    className?: string;
    onPrevMonth: () => void;
    onNextMonth: () => void;
    onToday?: () => void;
}

export const CalendarMonthNavigation = ({
    className,
    onPrevMonth,
    onNextMonth,
    onToday,
}: CalendarMonthNavigationProps) => (
    <div
        className={classNames('flex shrink-0 items-center gap-2', className)}
        role="group"
        aria-label="Month navigation"
    >
        {onToday ? (
            <Button type="button" variant="ghost" size="toolbar" onClick={onToday}>
                Today
            </Button>
        ) : null}
        <div className="flex rounded-md min-[641px]:bg-elevated min-[641px]:shadow-(--surface-shadow)">
            <Button type="button" variant="ghost" size="icon-toolbar" aria-label="Previous month" onClick={onPrevMonth}>
                <Icon.ChevronLeft width={18} height={18} aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon-toolbar" aria-label="Next month" onClick={onNextMonth}>
                <Icon.ChevronRight width={18} height={18} aria-hidden="true" />
            </Button>
        </div>
    </div>
);
