import { type RefObject, useEffect, useRef } from 'react';
import { Button, Text } from '~/components/ui';

interface Props {
    itemName: string;
    listRef: RefObject<HTMLElement | null>;
    loadedCount: number;
    totalCount: number;
    hasNextPage: boolean;
    isFetching: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
    onLoadMore: () => void;
}

export default function InfiniteListFooter({
    itemName,
    listRef,
    loadedCount,
    totalCount,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    onLoadMore,
}: Props) {
    const footerRef = useRef<HTMLDivElement>(null);
    const focusFromIndexRef = useRef<number | null>(null);

    useEffect(() => {
        const index = focusFromIndexRef.current;
        if (index === null || isFetchingNextPage || isFetchNextPageError) return;
        if (loadedCount <= index && hasNextPage) return;
        focusFromIndexRef.current = null;
        const items = Array.from(listRef.current?.children ?? []);
        const target = items[Math.min(index, items.length - 1)];
        target?.querySelector<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]')?.focus();
    }, [hasNextPage, isFetchNextPageError, isFetchingNextPage, listRef, loadedCount]);

    useEffect(() => {
        const footer = footerRef.current;
        if (
            !hasNextPage ||
            isFetching ||
            isFetchNextPageError ||
            !footer ||
            typeof IntersectionObserver === 'undefined'
        ) {
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    observer.disconnect();
                    onLoadMore();
                }
            },
            { root: footer.closest('main'), rootMargin: '0px 0px 200px 0px' },
        );
        observer.observe(footer);
        return () => observer.disconnect();
    }, [hasNextPage, isFetching, isFetchNextPageError, loadedCount, onLoadMore]);

    return (
        <>
            <span className="sr-only" role="status">{`${loadedCount} of ${totalCount} ${itemName} loaded`}</span>
            {hasNextPage && (
                <div ref={footerRef} className="flex flex-col items-center gap-2">
                    {isFetchNextPageError && (
                        <Text as="p" variant="meta" tone="secondary" role="status">
                            Could not load more {itemName}.
                        </Text>
                    )}
                    <Button
                        type="button"
                        variant="subtle"
                        size="sm"
                        aria-disabled={isFetching}
                        onClick={() => {
                            if (isFetching) return;
                            focusFromIndexRef.current = loadedCount;
                            onLoadMore();
                        }}
                    >
                        {isFetchingNextPage
                            ? `Loading more ${itemName}…`
                            : isFetchNextPageError
                              ? `Retry loading more ${itemName}`
                              : `Load more ${itemName}`}
                    </Button>
                </div>
            )}
        </>
    );
}
