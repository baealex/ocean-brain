import { Link } from '@tanstack/react-router';
import classNames from 'classnames';
import * as Icon from '~/components/icon';
import { Dropdown } from '~/components/shared';
import { MoreButton, Text } from '~/components/ui';
import type { Note } from '~/models/note.model';
import { timeSince } from '~/modules/time';
import { NOTE_ROUTE, TAG_NOTES_ROUTE } from '~/modules/url';
import { useWorkspace } from '~/store/workspace';

// Raise independent controls above the title link's full-card overlay.
const titleLinkClassName = classNames(
    'line-clamp-2 outline-none decoration-fg-tertiary underline-offset-[3px] hover:underline',
    'after:absolute after:-inset-px after:rounded-[16px] after:border after:border-transparent after:transition-colors',
    'hover:after:border-border-secondary hover:after:bg-hover-subtle',
    'focus-visible:after:border-border-focus',
    'focus-visible:after:shadow-[0_0_0_1px_var(--border-focus),0_0_0_4px_color-mix(in_srgb,var(--accent-soft-primary)_90%,transparent)]',
);
const raisedClassName = 'relative z-[1]';

interface Props extends Note {
    /** Shown when the list mixes workspaces, so each note says where it lives. */
    workspaceName?: string;
    onPinned?: () => void;
    onDelete?: () => void;
}

export default function NoteListCard({
    id,
    title,
    contentPreview,
    tags,
    pinned,
    updatedAt,
    workspaceName,
    onPinned,
    onDelete,
}: Props) {
    const context = useWorkspace();
    const tagSearch = { page: 1, ...context.scopeSearch };
    const updatedTimeSince = timeSince(Number(updatedAt));

    return (
        <div key={id} className="surface-base relative flex h-full flex-col px-4 py-3.5">
            {pinned && (
                <div className="absolute left-1/2 top-0 z-[1] -translate-x-1/2 -translate-y-[38%]">
                    <div className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border-secondary/70 bg-elevated text-fg-tertiary shadow-[0_8px_18px_-14px_rgba(23,29,38,0.32)]">
                        <Icon.Pin className="h-3.5 w-3.5" weight="fill" />
                        <span className="sr-only">Pinned note</span>
                    </div>
                </div>
            )}
            <div className="flex h-full flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                        {workspaceName && (
                            <Text
                                as="span"
                                variant="label"
                                weight="semibold"
                                tone="secondary"
                                className="inline-flex max-w-[140px] items-center rounded-full bg-muted px-2 py-0.5"
                            >
                                <span className="truncate">{workspaceName}</span>
                            </Text>
                        )}
                        <Text as="span" variant="label" weight="medium" tone="secondary">
                            Updated {updatedTimeSince}
                        </Text>
                    </div>
                    <div className={raisedClassName}>
                        <Dropdown
                            button={<MoreButton label="Note actions" size="sm" />}
                            items={[
                                {
                                    name: pinned ? 'Unpin' : 'Pin',
                                    onClick: () => onPinned?.(),
                                },
                                {
                                    name: 'Delete',
                                    onClick: () => onDelete?.(),
                                },
                            ]}
                        />
                    </div>
                </div>
                <div className="flex flex-1 flex-col justify-between gap-2.5">
                    <Text as="div" variant="body" weight="semibold" tracking="tight" className="leading-[1.45]">
                        <Link className={titleLinkClassName} to={NOTE_ROUTE} params={{ id }}>
                            {title || 'Untitled'}
                        </Link>
                    </Text>
                    {contentPreview?.trim() && (
                        <Text as="p" variant="meta" tone="secondary" className="line-clamp-2 break-words">
                            {contentPreview}
                        </Text>
                    )}
                    {tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {tags.map((tag) => (
                                <Link
                                    key={tag.id}
                                    className={raisedClassName}
                                    to={TAG_NOTES_ROUTE}
                                    params={{ id: tag.id }}
                                    search={tagSearch}
                                >
                                    <Text
                                        as="span"
                                        variant="label"
                                        weight="medium"
                                        tone="secondary"
                                        className="inline-flex items-center rounded-full border border-border-subtle bg-transparent px-2 py-0.5 transition-colors hover:bg-hover-subtle hover:text-fg-default"
                                    >
                                        {tag.name}
                                    </Text>
                                </Link>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
