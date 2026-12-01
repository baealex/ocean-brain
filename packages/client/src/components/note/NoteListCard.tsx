import * as Popover from '@radix-ui/react-popover';
import { Link } from '@tanstack/react-router';
import * as Icon from '~/components/icon';
import { Dropdown } from '~/components/shared';
import { MoreButton } from '~/components/ui';
import type { Note } from '~/models/note.model';
import { timeSince } from '~/modules/time';
import { NOTE_ROUTE, TAG_NOTES_ROUTE } from '~/modules/url';
import { useWorkspace } from '~/store/workspace';

const titleLinkClassName =
    'line-clamp-2 outline-none after:absolute after:inset-0 after:rounded-lg hover:text-accent-primary focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-border-focus';
const tagLinkClassName =
    'focus-ring-soft relative z-[1] inline-flex min-w-0 items-center rounded-sm outline-none max-[999px]:min-h-10 hover:text-accent-primary';
const compactUnits: Record<string, string> = {
    second: 's',
    minute: 'm',
    hour: 'h',
    day: 'd',
    month: 'mo',
    year: 'y',
};

interface Props extends Note {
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
    const compactTime = updatedTimeSince.replace(
        /(\d+) (\w+?)s? ago/,
        (_, value: string, unit: string) => `${value}${compactUnits[unit] ?? unit}`,
    );

    const renderTag = (tag: Note['tags'][number]) => (
        <Link key={tag.id} className={tagLinkClassName} to={TAG_NOTES_ROUTE} params={{ id: tag.id }} search={tagSearch}>
            <span className="soft-chip truncate">{tag.name}</span>
        </Link>
    );

    return (
        <article className="note-card">
            <h2 className="note-title flex items-start gap-1.5">
                {pinned && (
                    <>
                        <Icon.Pin
                            aria-hidden="true"
                            className="mt-[5px] size-3.5 shrink-0 text-accent-primary"
                            weight="fill"
                        />
                        <span className="sr-only">Pinned note: </span>
                    </>
                )}
                <Link className={titleLinkClassName} to={NOTE_ROUTE} params={{ id }}>
                    {title || 'Untitled'}
                </Link>
            </h2>
            <div className="absolute right-2 top-2 z-[1]">
                <Dropdown
                    button={<MoreButton label="Note actions" size="sm" />}
                    items={[
                        { name: pinned ? 'Unpin' : 'Pin', onClick: () => onPinned?.() },
                        { name: 'Delete', onClick: () => onDelete?.() },
                    ]}
                />
            </div>
            {contentPreview?.trim() && (
                <div className="note-preview">
                    <p className="line-clamp-2 break-words">{contentPreview}</p>
                </div>
            )}
            <div className="note-footer">
                {workspaceName && (
                    <span className="relative z-[1] max-w-28 shrink truncate" title={workspaceName}>
                        {workspaceName}
                    </span>
                )}
                <div className="flex min-w-0 flex-1 items-center gap-1">
                    {tags.slice(0, 2).map(renderTag)}
                    {tags.length > 2 && (
                        <Popover.Root>
                            <Popover.Trigger asChild>
                                <button
                                    type="button"
                                    aria-label={`${tags.length - 2} more tags`}
                                    className="focus-ring-soft relative z-[1] min-h-7 shrink-0 rounded-sm px-1 text-fg-secondary max-[999px]:min-h-10 max-[999px]:min-w-10 hover:bg-muted"
                                >
                                    +{tags.length - 2}
                                </button>
                            </Popover.Trigger>
                            <Popover.Portal>
                                <Popover.Content
                                    aria-label="Note tags"
                                    sideOffset={8}
                                    collisionPadding={12}
                                    className="surface-floating z-[1100] flex max-w-72 flex-wrap gap-2 p-3"
                                >
                                    {tags.slice(2).map(renderTag)}
                                </Popover.Content>
                            </Popover.Portal>
                        </Popover.Root>
                    )}
                </div>
                <time
                    className="relative z-[1] ml-auto shrink-0"
                    dateTime={new Date(Number(updatedAt)).toISOString()}
                    title={`Updated ${updatedTimeSince}`}
                    aria-label={`Updated ${updatedTimeSince}`}
                >
                    {compactTime}
                </time>
            </div>
        </article>
    );
}
