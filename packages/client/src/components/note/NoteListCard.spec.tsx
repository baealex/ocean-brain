import {
    createMemoryHistory,
    createRootRoute,
    createRoute,
    createRouter,
    RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Note } from '~/models/note.model';

import { NOTE_ROUTE } from '~/modules/url';

import NoteListCard from './NoteListCard';

const renderCard = async (
    id: string,
    title: string,
    contentPreview?: string,
    tags: Note['tags'] = [],
    pinned = false,
) => {
    const rootRoute = createRootRoute({
        component: () => (
            <NoteListCard
                id={id}
                title={title}
                contentPreview={contentPreview}
                tags={tags}
                pinned={pinned}
                createdAt={Date.now()}
                updatedAt={Date.now()}
            />
        ),
    });
    const noteRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: NOTE_ROUTE,
        component: () => null,
    });
    const router = createRouter({
        routeTree: rootRoute.addChildren([noteRoute]),
        history: createMemoryHistory({ initialEntries: [`/${id}`] }),
    });

    render(<RouterProvider router={router} />);

    await act(async () => {
        await router.load();
    });
};

describe('<NoteListCard />', () => {
    it('gives a note with body text a named link, preview, and actions', async () => {
        await renderCard('note-3', 'Weekly plan', 'Ship the release notes before Friday');

        expect(screen.getByRole('link', { name: 'Weekly plan' })).toHaveAttribute('href', '/note-3');
        expect(screen.getByText('Ship the release notes before Friday')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Note actions' })).toBeInTheDocument();
    });

    it('announces a pinned note without changing the title link name', async () => {
        await renderCard('note-pinned', 'Pinned memo', undefined, [], true);

        expect(screen.getByRole('link', { name: 'Pinned memo' })).toHaveAttribute('href', '/note-pinned');
        expect(screen.getByRole('heading', { name: /^Pinned note:\s*Pinned memo$/ })).toBeInTheDocument();
    });

    it('keeps every extra tag available through the tag disclosure', async () => {
        const user = userEvent.setup();
        await renderCard('note-5', 'Tagged note', 'A preview', [
            { id: '1', name: '@research' },
            { id: '2', name: '@graph' },
            { id: '3', name: '@reading' },
        ]);

        expect(screen.getByRole('link', { name: '@research' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: '@graph' })).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: '@reading' })).not.toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: '1 more tags' }));

        expect(screen.getByRole('link', { name: '@reading' })).toHaveAttribute('href', '/tag/3?page=1');
    });

    it('renders no body preview when the preview is blank', async () => {
        await renderCard('note-4', 'Empty note', '  ');

        expect(document.querySelector('p')).toBeNull();
    });
});
