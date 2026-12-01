import { useMemo, useRef } from 'react';

import { CalendarDay } from './CalendarDay';
import { CalendarDayDetail } from './CalendarDayDetail';
import { CalendarGrid } from './CalendarGrid';
import type { CalendarDayData, CalendarDisplayType } from './types';

interface CalendarMonthProps {
    days: CalendarDayData[];
    type: CalendarDisplayType;
    isLoading: boolean;
    selectedDayKey?: string;
    onSelectedDayChange: (dayKey: string) => void;
}

export const CalendarMonth = ({ days, type, isLoading, selectedDayKey, onSelectedDayChange }: CalendarMonthProps) => {
    const selectedDay = useMemo(() => days.find((day) => day.key === selectedDayKey), [days, selectedDayKey]);
    const detailRef = useRef<HTMLElement>(null);
    const selectDay = (dayKey: string) => {
        onSelectedDayChange(dayKey);
        if (window.matchMedia?.('(min-width: 1280px)').matches) return;
        requestAnimationFrame(() => {
            const heading = detailRef.current?.querySelector<HTMLElement>('[data-day-heading]');
            if (!heading) return;
            const { top, bottom } = heading.getBoundingClientRect();
            if (top >= 0 && bottom <= window.innerHeight) return;
            heading.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
            heading.focus({ preventScroll: true });
        });
    };

    return (
        <div className="grid min-w-0 items-start gap-2 min-[641px]:gap-4 xl:grid-cols-[minmax(0,1fr)_18rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]">
            <CalendarGrid isLoading={isLoading} className="surface-base p-1 min-[641px]:p-1.5">
                {days.map((day) => (
                    <CalendarDay
                        key={day.key}
                        year={day.year}
                        month={day.month}
                        day={day.day}
                        isCurrentMonth={day.isCurrentMonth}
                        isSunday={day.isSunday}
                        isToday={day.isToday}
                        isSelected={day.key === selectedDayKey}
                        isPast={day.isPast}
                        notes={day.notes}
                        reminders={day.reminders}
                        onSelect={() => selectDay(day.key)}
                    />
                ))}
            </CalendarGrid>
            <aside ref={detailRef} className="surface-base min-w-0 p-4 sm:p-5" aria-label="Selected day">
                <CalendarDayDetail day={selectedDay} type={type} isLoading={isLoading} />
            </aside>
        </div>
    );
};
