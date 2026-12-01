interface CalendarCellState {
    isCurrentMonth: boolean;
    isSelected: boolean;
}

interface CalendarDayNumberState {
    isCurrentMonth: boolean;
    isWeekend: boolean;
    isToday: boolean;
}

export const getCalendarCellClassName = ({ isCurrentMonth, isSelected }: CalendarCellState) => {
    if (!isCurrentMonth) {
        return 'bg-subtle text-fg-tertiary hover:bg-muted';
    }
    if (isSelected) {
        return 'z-10 bg-surface ring-2 ring-inset ring-accent-primary';
    }
    return 'bg-surface hover:bg-hover-subtle';
};

export const getCalendarDayNumberClassName = ({ isCurrentMonth, isWeekend, isToday }: CalendarDayNumberState) => {
    if (!isCurrentMonth) {
        return 'font-medium text-fg-tertiary';
    }
    if (isToday) {
        return 'bg-accent-soft-primary font-bold text-accent-primary';
    }
    return isWeekend ? 'font-semibold text-fg-weekend' : 'font-bold text-fg-default';
};
