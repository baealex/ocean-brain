interface CalendarCellState {
    isCurrentMonth: boolean;
    isSelected: boolean;
}

interface CalendarDayNumberState {
    isCurrentMonth: boolean;
    isToday: boolean;
    isSelected: boolean;
}

export const getCalendarCellClassName = ({ isCurrentMonth, isSelected }: CalendarCellState) => {
    if (!isCurrentMonth) {
        return 'text-fg-tertiary hover:bg-hover-subtle';
    }
    if (isSelected) {
        return 'min-[641px]:bg-accent-soft-primary';
    }
    return 'hover:bg-hover-subtle';
};

export const getCalendarDayNumberClassName = ({ isCurrentMonth, isToday, isSelected }: CalendarDayNumberState) => {
    if (!isCurrentMonth) {
        return 'text-fg-tertiary';
    }
    if (isToday) {
        return isSelected
            ? 'bg-accent-primary font-bold text-fg-on-filled max-[641px]:ring-2 max-[641px]:ring-accent-soft-primary'
            : 'bg-accent-primary font-bold text-fg-on-filled';
    }
    if (isSelected) {
        return 'text-fg-default max-[641px]:bg-accent-soft-primary';
    }
    return 'text-fg-default';
};
