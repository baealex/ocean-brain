import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps, ReactNode } from 'react';
import { fetchViewCalendarNotes } from '~/apis/view.api';
import type { View } from '~/models/view.model';
import type { ViewNavigationState } from '~/modules/view-route-state';
import { createQueryClientWrapper } from '~/test/test-utils';
import ViewCalendarRenderer from './ViewCalendarRenderer';

vi.mock('@tanstack/react-router', () => ({
    Link: ({ children, params }: { children: ReactNode; params?: { id?: string } }) => (
        <a href={`/notes/${params?.id ?? ''}`}>{children}</a>
    ),
}));

vi.mock('~/apis/view.api', () => ({
    fetchViewCalendarNotes: vi.fn(),
}));

const createView = (patch: Partial<View> = {}): View => ({
    id: 'view-1',
    groupId: 'group-1',
    title: 'Recently edited',
    displayType: 'calendar',
    displayOptions: {
        tableColumns: ['title'],
        tablePropertyKeys: [],
        boardGroupByPropertyKey: null,
        calendarDateField: 'updatedAt',
        calendarDatePropertyKey: null,
    },
    tagNames: ['@ocean'],
    mode: 'and',
    propertyFilters: [],
    sortBy: 'updatedAt',
    sortOrder: 'desc',
    limit: 5,
    order: 0,
    ...patch,
});

const renderCalendar = (
    onNavigationStateChange = vi.fn(),
    view = createView(),
    calendarDateProperty?: ComponentProps<typeof ViewCalendarRenderer>['calendarDateProperty'],
    navigationState: ViewNavigationState = { calendar: { year: 2026, month: 8 } },
) => {
    const { Wrapper } = createQueryClientWrapper();

    render(
        <ViewCalendarRenderer
            view={view}
            calendarDateProperty={calendarDateProperty}
            navigationState={navigationState}
            onNavigationStateChange={onNavigationStateChange}
        />,
        { wrapper: Wrapper },
    );

    return { onNavigationStateChange };
};

describe('<ViewCalendarRenderer />', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(fetchViewCalendarNotes).mockResolvedValue({
            type: 'success',
            viewCalendarNotes: [
                {
                    id: 'note-1',
                    title: 'Edited note',
                    calendarDate: String(new Date(2026, 7, 12, 9, 30).getTime()),
                },
            ],
        } as never);
    });

    it('opens matching notes from their configured calendar day', async () => {
        const user = userEvent.setup();
        renderCalendar();

        await waitFor(() => {
            expect(fetchViewCalendarNotes).toHaveBeenCalledWith('view-1', {
                start: new Date(2026, 7, 1).toISOString(),
                end: new Date(2026, 8, 1).toISOString(),
            });
        });

        const dayButton = await screen.findByRole('button', {
            name: 'Wednesday, August 12, 2026, 1 note',
        });
        expect(dayButton).toHaveClass('min-h-[52px]', 'min-[641px]:min-h-20', 'min-[1024px]:min-h-28');
        await user.click(dayButton);

        expect(await screen.findByRole('link', { name: /Edited note/ })).toBeInTheDocument();
        expect(screen.getByText('1 matching note')).toBeInTheDocument();
    });

    it('stores month navigation in the owning view URL state', async () => {
        const user = userEvent.setup();
        const { onNavigationStateChange } = renderCalendar(vi.fn(), createView(), undefined, {});
        const nextMonth = new Date();
        nextMonth.setDate(1);
        nextMonth.setMonth(nextMonth.getMonth() + 1);

        await user.click(screen.getByRole('button', { name: 'Next month' }));

        const updater = onNavigationStateChange.mock.calls[0]?.[0] as (
            current: ViewNavigationState,
        ) => ViewNavigationState;
        expect(updater({})).toEqual({
            calendar: { year: nextMonth.getFullYear(), month: nextMonth.getMonth() + 1 },
        });
    });

    it('omits the empty trailing week in a five-week month', async () => {
        renderCalendar(vi.fn(), createView(), undefined, { calendar: { year: 2026, month: 12 } });

        const calendar = screen.getByRole('region', { name: 'December 2026 note calendar' });
        expect(calendar.querySelectorAll('button')).toHaveLength(35);
        expect(screen.queryByRole('button', { name: /Sunday, January 3, 2027/ })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Thursday, December 31, 2026, 0 notes' })).toBeEnabled();
        await screen.findByText('1 matching note in December 2026');
    });

    it('places date properties on their saved day without timezone shifting', async () => {
        const user = userEvent.setup();
        vi.mocked(fetchViewCalendarNotes).mockResolvedValue({
            type: 'success',
            viewCalendarNotes: [{ id: 'note-1', title: 'Due note', calendarDate: '2026-08-12' }],
        } as never);
        const view = createView({
            displayOptions: {
                ...createView().displayOptions,
                calendarDateField: 'property',
                calendarDatePropertyKey: 'due-date',
            },
        });

        renderCalendar(vi.fn(), view, {
            key: 'due-date',
            name: 'Due date',
            valueType: 'date',
            noteCount: 1,
            options: [],
            updatedAt: '2026-08-01T00:00:00.000Z',
        });

        await waitFor(() => {
            expect(fetchViewCalendarNotes).toHaveBeenCalledWith('view-1', {
                start: '2026-08-01T00:00:00.000Z',
                end: '2026-09-01T00:00:00.000Z',
            });
        });

        expect(screen.getByText('Notes placed by due date')).toBeInTheDocument();
        await user.click(
            await screen.findByRole('button', {
                name: 'Wednesday, August 12, 2026, 1 note',
            }),
        );
        expect(await screen.findByRole('link', { name: /Due note/ })).toBeInTheDocument();
        expect(screen.queryByText('00:00')).not.toBeInTheDocument();
    });

    it('renders a retry state when the calendar query fails', async () => {
        vi.mocked(fetchViewCalendarNotes).mockResolvedValue({
            type: 'error',
            errors: [{ message: 'Failed' }],
        } as never);

        renderCalendar();

        expect(await screen.findByText('Failed to load this calendar')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });
});
