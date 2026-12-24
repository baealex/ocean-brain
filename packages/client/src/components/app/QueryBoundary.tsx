import { QueryErrorResetBoundary, useQueryClient } from '@tanstack/react-query';
import { Component, type ReactNode, Suspense, useLayoutEffect, useReducer } from 'react';

import { QueryErrorView } from './RouteFeedback';

interface ResettableErrorBoundaryProps {
    children: ReactNode;
    onReset?: () => void;
    resetKeys?: unknown[];
    fallbackRender: (props: { error: unknown; resetErrorBoundary: () => void }) => ReactNode;
}

interface ResettableErrorBoundaryState {
    error: unknown | null;
}

interface PendingFallbackProps {
    children: ReactNode;
    onQuerySettled: () => void;
}

interface QueryBoundaryProps {
    children: ReactNode;
    fallback: ReactNode;
    errorTitle: string;
    errorDescription?: string;
    resetKeys?: unknown[];
    renderError?: (props: { error: unknown; retry: () => void }) => ReactNode;
}

const hasResetKeysChanged = (prevResetKeys: unknown[] = [], resetKeys: unknown[] = []) => {
    return (
        prevResetKeys.length !== resetKeys.length ||
        prevResetKeys.some((value, index) => !Object.is(value, resetKeys[index]))
    );
};

class ResettableErrorBoundary extends Component<ResettableErrorBoundaryProps, ResettableErrorBoundaryState> {
    state: ResettableErrorBoundaryState = { error: null };

    static getDerivedStateFromError(error: unknown) {
        return { error };
    }

    componentDidUpdate(prevProps: Readonly<ResettableErrorBoundaryProps>) {
        if (this.state.error !== null && hasResetKeysChanged(prevProps.resetKeys, this.props.resetKeys)) {
            this.resetErrorBoundary();
        }
    }

    resetErrorBoundary = () => {
        this.props.onReset?.();
        this.setState({ error: null });
    };

    render() {
        if (this.state.error !== null) {
            return this.props.fallbackRender({
                error: this.state.error,
                resetErrorBoundary: this.resetErrorBoundary,
            });
        }

        return this.props.children;
    }
}

function PendingFallback({ children, onQuerySettled }: PendingFallbackProps) {
    const queryCache = useQueryClient().getQueryCache();

    useLayoutEffect(
        () =>
            queryCache.subscribe((event) => {
                if (event.type === 'updated' && (event.action.type === 'success' || event.action.type === 'error')) {
                    onQuerySettled();
                }
            }),
        [onQuerySettled, queryCache],
    );

    return children;
}

export function QueryBoundary({
    children,
    fallback,
    errorTitle,
    errorDescription,
    resetKeys,
    renderError,
}: QueryBoundaryProps) {
    const [, retryContent] = useReducer((attempt: number) => attempt + 1, 0);

    return (
        <QueryErrorResetBoundary>
            {({ reset }) => (
                <ResettableErrorBoundary
                    onReset={reset}
                    resetKeys={resetKeys}
                    fallbackRender={({ error, resetErrorBoundary }) =>
                        renderError ? (
                            renderError({
                                error,
                                retry: resetErrorBoundary,
                            })
                        ) : (
                            <QueryErrorView
                                title={errorTitle}
                                description={errorDescription}
                                error={error}
                                onRetry={resetErrorBoundary}
                            />
                        )
                    }
                >
                    <Suspense fallback={<PendingFallback onQuerySettled={retryContent}>{fallback}</PendingFallback>}>
                        {children}
                    </Suspense>
                </ResettableErrorBoundary>
            )}
        </QueryErrorResetBoundary>
    );
}
