import { useSuspenseQuery } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createQueryClientWrapper } from '~/test/test-utils';

import { QueryBoundary } from './QueryBoundary';

const runScheduledTasks = async () => {
    for (let turn = 0; turn < 5; turn += 1) {
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
};

describe('QueryBoundary', () => {
    let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        consoleErrorSpy.mockRestore();
    });

    it('replaces the suspense fallback as soon as the query resolves', async () => {
        let resolveQuery: ((value: string) => void) | undefined;

        function PendingHarness() {
            const { data } = useSuspenseQuery({
                queryKey: ['pending-boundary'],
                queryFn: () =>
                    new Promise<string>((resolve) => {
                        resolveQuery = resolve;
                    }),
            });

            return <div>{data}</div>;
        }

        const { Wrapper } = createQueryClientWrapper();

        render(
            <QueryBoundary fallback={<div>Loading boundary</div>} errorTitle="Failed to load pending data">
                <PendingHarness />
            </QueryBoundary>,
            { wrapper: Wrapper },
        );

        expect(screen.getByText('Loading boundary')).toBeInTheDocument();

        resolveQuery?.('Resolved data');
        await runScheduledTasks();

        expect(screen.getByText('Resolved data')).toBeInTheDocument();
        expect(screen.queryByText('Loading boundary')).not.toBeInTheDocument();
    });

    it('shows each failed attempt until a retry recovers the suspense query', async () => {
        const user = userEvent.setup();
        let attempts = 0;

        function RetriableHarness() {
            const { data } = useSuspenseQuery({
                queryKey: ['retry-boundary'],
                queryFn: async () => {
                    attempts += 1;

                    if (attempts < 3) {
                        throw new Error(`Attempt ${attempts} failed`);
                    }

                    return 'Recovered data';
                },
            });

            return <div>{data}</div>;
        }

        const { Wrapper } = createQueryClientWrapper();

        render(
            <QueryBoundary
                fallback={<div>Loading boundary</div>}
                errorTitle="Failed to load retriable data"
                renderError={({ error, retry }) => (
                    <div>
                        <p>{error instanceof Error ? error.message : 'Unknown error'}</p>
                        <button onClick={retry}>Retry boundary</button>
                    </div>
                )}
            >
                <RetriableHarness />
            </QueryBoundary>,
            { wrapper: Wrapper },
        );

        expect(await screen.findByText('Attempt 1 failed')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Retry boundary' }));

        expect(await screen.findByText('Attempt 2 failed')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Retry boundary' }));

        expect(await screen.findByText('Recovered data')).toBeInTheDocument();
    });
});
