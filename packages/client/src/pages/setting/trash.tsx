import { useMutation, useQuery, useQueryClient, useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import dayjs from 'dayjs';
import { type ReactNode, useMemo, useRef, useState } from 'react';
import type { TrashedNote } from '~/apis/note.api';
import {
    fetchBackReferences,
    fetchTrashedNote,
    fetchTrashedNotes,
    purgeTrashedNote,
    restoreTrashedNote,
} from '~/apis/note.api';
import { QueryBoundary } from '~/components/app';
import * as Icon from '~/components/icon';
import { NoteReferenceWarningModal } from '~/components/note';
import { Button, Modal, PageLayout, Skeleton } from '~/components/shared';
import InfiniteListFooter from '~/components/shared/InfiniteListFooter';
import { Text, useConfirm, useToast } from '~/components/ui';
import { useWorkspaceScope } from '~/hooks/useWorkspaceScope';
import type { Note } from '~/models/note.model';
import { queryKeys } from '~/modules/query-key-factory';
import { invalidateQueriesForNoteDelete } from '~/modules/server-event-invalidation';
import { getTrashDaysLeft, TRASH_RETENTION_DAYS } from '~/modules/trash-retention';
import { NOTE_ROUTE, SETTINGS_ROUTE, SETTINGS_TRASH_ROUTE, SETTINGS_WORKSPACE_ROUTE } from '~/modules/url';
import { useWorkspace } from '~/store/workspace';

const PAGE_SIZE = 25;
const Route = getRouteApi(SETTINGS_TRASH_ROUTE);
const PAGE_DESCRIPTION = `Deleted notes stay here for ${TRASH_RETENTION_DAYS} days before permanent removal.`;
const PERMANENT_DELETE_REFERENCE_WARNING = {
    title: 'Permanently delete note?',
    description:
        'This note is referenced by the notes below. If you permanently delete it, those links will stay broken. Other notes will not be edited automatically.',
    confirmLabel: 'Delete now',
    confirmVariant: 'danger' as const,
};

interface PurgeWarningState {
    id: string;
    backReferences: Pick<Note, 'id' | 'title'>[];
}

const formatDate = (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm');

interface TrashListNote extends TrashedNote {
    workspaceId?: string;
}

const TrashLayout = ({ totalCount, children }: { totalCount?: number; children: ReactNode }) => {
    const { multiple, workspaceId, activeWorkspace } = useWorkspace();

    return (
        <PageLayout
            title="Trash"
            variant="none"
            backLink={
                <Link
                    to={multiple ? SETTINGS_WORKSPACE_ROUTE : SETTINGS_ROUTE}
                    search={multiple ? { workspace: workspaceId } : {}}
                    className="focus-ring-soft inline-flex min-h-10 max-w-full items-center gap-2 rounded-sm text-meta text-fg-secondary outline-none hover:text-fg-default hover:underline"
                >
                    <Icon.ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                        {multiple
                            ? `Workspace settings${activeWorkspace ? ` · ${activeWorkspace.name}` : ''}`
                            : 'Settings'}
                    </span>
                </Link>
            }
        >
            <div className="flex flex-col gap-4">
                <div className="mb-1">
                    <header className="flex flex-wrap items-baseline gap-x-3">
                        <Text as="h1" variant="display" weight="bold" tracking="tighter">
                            Trash
                        </Text>
                        <Text as="p" variant="meta" tone="secondary" role="status">
                            {totalCount === undefined
                                ? null
                                : `${totalCount.toLocaleString()} note${totalCount === 1 ? '' : 's'}`}
                        </Text>
                    </header>
                    <Text as="p" variant="meta" tone="tertiary" className="mt-1">
                        {PAGE_DESCRIPTION}
                    </Text>
                </div>
                {children}
            </div>
        </PageLayout>
    );
};

interface TrashedNoteContentModalProps {
    note: TrashedNote | null;
    onClose: () => void;
}

const TrashedNoteContentModal = ({ note, onClose }: TrashedNoteContentModalProps) => {
    const noteId = note?.id ?? '';
    const title = note?.title || 'Untitled note';
    const noteQuery = useQuery({
        queryKey: queryKeys.notes.trashDetail(noteId),
        enabled: Boolean(note),
        queryFn: async () => {
            const response = await fetchTrashedNote(noteId);

            if (response.type === 'error') {
                throw response;
            }

            if (!response.trashedNote) {
                throw new Error('Trashed note not found');
            }

            return response.trashedNote;
        },
    });
    const content = noteQuery.data?.contentAsMarkdown.trim() ?? '';

    return (
        <Modal isOpen={Boolean(note)} onClose={onClose} variant="inspect">
            <Modal.Header title={title} onClose={onClose} />
            <Modal.Body>
                <div className="flex flex-col gap-3">
                    {note && (
                        <Text as="p" variant="meta" tone="secondary">
                            Deleted {formatDate(note.deletedAt)}
                        </Text>
                    )}
                    {noteQuery.isLoading && (
                        <Text as="p" variant="meta" tone="secondary">
                            Loading deleted note content...
                        </Text>
                    )}
                    {noteQuery.isError && (
                        <Text as="p" variant="meta" tone="error">
                            Failed to load deleted note content.
                        </Text>
                    )}
                    {!noteQuery.isLoading && !noteQuery.isError && content && (
                        <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-[14px] border border-border-subtle bg-hover-subtle/50 px-4 py-3 text-sm leading-6 text-fg-secondary">
                            {content}
                        </pre>
                    )}
                    {!noteQuery.isLoading && !noteQuery.isError && !content && (
                        <Text
                            as="p"
                            variant="meta"
                            tone="secondary"
                            className="rounded-[14px] border border-border-subtle bg-hover-subtle/50 px-4 py-3"
                        >
                            No readable content was found for this deleted note.
                        </Text>
                    )}
                </div>
            </Modal.Body>
            <Modal.Footer>
                <Button variant="raised" size="sm" onClick={onClose}>
                    Close
                </Button>
            </Modal.Footer>
        </Modal>
    );
};

const TrashSkeleton = () => {
    return (
        <TrashLayout>
            <div role="status" aria-label="Loading trash" className="flex flex-col gap-3">
                {Array.from({ length: 3 }, (_, index) => (
                    <Skeleton key={index} height="140px" />
                ))}
            </div>
        </TrashLayout>
    );
};

const TrashContent = () => {
    const { isAll, workspaces } = useWorkspace();
    const scope = useWorkspaceScope();
    const navigate = Route.useNavigate();
    const queryClient = useQueryClient();
    const toast = useToast();
    const confirm = useConfirm();
    const [selectedContentNoteId, setSelectedContentNoteId] = useState<string | null>(null);
    const [purgeWarningState, setPurgeWarningState] = useState<PurgeWarningState | null>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const { data, fetchNextPage, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError } =
        useSuspenseInfiniteQuery({
            queryKey: queryKeys.notes.trash({
                scope,
                limit: PAGE_SIZE,
                offset: 0,
            }),
            initialPageParam: 0,
            queryFn: async ({ pageParam }) => {
                const response = await fetchTrashedNotes({
                    scope,
                    limit: PAGE_SIZE,
                    offset: pageParam,
                });

                if (response.type === 'error') {
                    throw response;
                }

                return { ...response.trashedNotes, offset: pageParam };
            },
            getNextPageParam: (lastPage) => {
                const nextOffset = lastPage.offset + lastPage.notes.length;
                return nextOffset > lastPage.offset && nextOffset < lastPage.totalCount ? nextOffset : undefined;
            },
        });
    const notes = useMemo(
        () => Array.from(new Map(data.pages.flatMap((part) => part.notes.map((note) => [note.id, note]))).values()),
        [data.pages],
    );
    const totalCount = data.pages.at(-1)?.totalCount ?? 0;

    const restoreMutation = useMutation({
        mutationFn: restoreTrashedNote,
        onSuccess: async (response) => {
            if (response.type === 'error') {
                throw response;
            }

            await invalidateQueriesForNoteDelete(queryClient);

            toast('The note has been restored.');
            navigate({
                to: NOTE_ROUTE,
                params: { id: response.restoreTrashedNote.id },
            });
        },
        onError: () => {
            toast('Failed to restore the note.');
        },
    });

    const purgeMutation = useMutation({
        mutationFn: purgeTrashedNote,
        onSuccess: async (response) => {
            if (response.type === 'error') {
                throw response;
            }

            await queryClient.invalidateQueries({
                queryKey: queryKeys.notes.trashAll(),
                exact: false,
            });

            toast('The note has been permanently deleted.');
        },
        onError: () => {
            toast('Failed to permanently delete the note.');
        },
    });

    const handlePurgeWarningConfirm = () => {
        if (!purgeWarningState) {
            return;
        }

        const { id } = purgeWarningState;
        setPurgeWarningState(null);
        purgeMutation.mutate(id);
    };

    const handlePurge = async (id: string) => {
        const backReferencesResponse = await fetchBackReferences(id);

        if (backReferencesResponse.type === 'error') {
            toast('Failed to check linked notes before permanently deleting this note.');
            return;
        }

        queryClient.setQueryData(queryKeys.notes.backReferences(id), backReferencesResponse.backReferences);

        if (backReferencesResponse.backReferences.length > 0) {
            setPurgeWarningState({
                id,
                backReferences: backReferencesResponse.backReferences,
            });
            return;
        }

        if (await confirm('Permanently delete this note? This cannot be undone.')) {
            purgeMutation.mutate(id);
        }
    };

    const selectedContentNote = notes.find((note) => note.id === selectedContentNoteId) ?? null;

    return (
        <TrashLayout totalCount={totalCount}>
            {notes.length === 0 ? (
                <div className="py-10 text-center">
                    <Text as="h2" variant="heading" weight="bold">
                        Trash is empty
                    </Text>
                    <Text as="p" variant="meta" tone="tertiary" className="mt-2">
                        Deleted notes will appear here.
                    </Text>
                </div>
            ) : (
                <>
                    <div ref={listRef} className="flex flex-col gap-3">
                        {notes.map((note: TrashListNote) => {
                            const daysLeft = getTrashDaysLeft(note.deletedAt);
                            const workspaceName = isAll
                                ? (workspaces.find((workspace) => workspace.id === note.workspaceId)?.name ??
                                  'Unknown workspace')
                                : undefined;

                            return (
                                <article key={note.id} className="result-item">
                                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                        <div className="min-w-0 flex-1">
                                            <Text
                                                as="h2"
                                                variant="body"
                                                weight="bold"
                                                className="[overflow-wrap:anywhere]"
                                            >
                                                {note.pinned && (
                                                    <span
                                                        title="Pinned"
                                                        className="mr-1.5 inline-flex align-middle text-accent-primary"
                                                    >
                                                        <Icon.Pin className="size-3.5" aria-hidden="true" />
                                                    </span>
                                                )}
                                                <button
                                                    type="button"
                                                    className="focus-ring-soft min-h-10 rounded-sm text-left outline-none hover:underline"
                                                    onClick={() => setSelectedContentNoteId(note.id)}
                                                >
                                                    {note.title || 'Untitled note'}
                                                </button>
                                            </Text>
                                            {note.contentPreview && (
                                                <Text
                                                    as="p"
                                                    variant="meta"
                                                    tone="secondary"
                                                    className="mt-1 line-clamp-2 whitespace-pre-wrap [overflow-wrap:anywhere]"
                                                >
                                                    {note.contentPreview}
                                                </Text>
                                            )}
                                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-fg-tertiary">
                                                {workspaceName && (
                                                    <span className="[overflow-wrap:anywhere]">{workspaceName}</span>
                                                )}
                                                <time dateTime={note.deletedAt}>
                                                    Deleted {formatDate(note.deletedAt)}
                                                </time>
                                                <Text
                                                    as="span"
                                                    variant="meta"
                                                    tone={daysLeft <= 3 ? 'error' : 'tertiary'}
                                                >
                                                    {`${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}
                                                </Text>
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                                            <Button
                                                variant="raised"
                                                size="sm"
                                                isLoading={
                                                    restoreMutation.isPending && restoreMutation.variables === note.id
                                                }
                                                onClick={() => restoreMutation.mutate(note.id)}
                                            >
                                                Restore
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setSelectedContentNoteId(note.id)}
                                            >
                                                View content
                                            </Button>
                                            <Button
                                                variant="ghost-danger"
                                                size="sm"
                                                isLoading={
                                                    purgeMutation.isPending && purgeMutation.variables === note.id
                                                }
                                                onClick={() => handlePurge(note.id)}
                                            >
                                                Delete now
                                            </Button>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                    <InfiniteListFooter
                        itemName="notes"
                        listRef={listRef}
                        loadedCount={notes.length}
                        totalCount={totalCount}
                        hasNextPage={hasNextPage}
                        isFetching={isFetching}
                        isFetchingNextPage={isFetchingNextPage}
                        isFetchNextPageError={isFetchNextPageError}
                        onLoadMore={() => void fetchNextPage({ cancelRefetch: false })}
                    />
                </>
            )}
            <TrashedNoteContentModal note={selectedContentNote} onClose={() => setSelectedContentNoteId(null)} />
            <NoteReferenceWarningModal
                isOpen={Boolean(purgeWarningState)}
                title={PERMANENT_DELETE_REFERENCE_WARNING.title}
                description={PERMANENT_DELETE_REFERENCE_WARNING.description}
                references={purgeWarningState?.backReferences ?? []}
                confirmLabel={PERMANENT_DELETE_REFERENCE_WARNING.confirmLabel}
                confirmVariant={PERMANENT_DELETE_REFERENCE_WARNING.confirmVariant}
                onClose={() => setPurgeWarningState(null)}
                onConfirm={handlePurgeWarningConfirm}
            />
        </TrashLayout>
    );
};

const Trash = () => {
    const scopeKey = JSON.stringify(useWorkspaceScope());

    return (
        <QueryBoundary
            fallback={<TrashSkeleton />}
            errorTitle="Failed to load trash"
            errorDescription="Retry loading deleted notes"
            resetKeys={[scopeKey]}
        >
            <TrashContent key={scopeKey} />
        </QueryBoundary>
    );
};

export default Trash;
