import type { DragEndEvent } from '@dnd-kit/core';
import { closestCenter, DndContext, KeyboardSensor, MouseSensor, useSensor, useSensors } from '@dnd-kit/core';
import { restrictToHorizontalAxis } from '@dnd-kit/modifiers';
import {
    horizontalListSortingStrategy,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import classNames from 'classnames';
import type { ReactNode } from 'react';

import * as Icon from '~/components/icon';
import { Button } from '~/components/shared';
import type { ViewGroup } from '~/models/view.model';

const groupChromeClassName =
    'group flex h-11 max-w-[72vw] shrink-0 items-center rounded-md transition-colors sm:max-w-[176px]';
const groupTriggerClassName =
    'focus-ring-soft inline-flex h-full min-w-0 flex-1 touch-pan-x items-center gap-1 rounded-md px-3 text-meta outline-none transition-colors';

interface SortableViewGroupProps {
    readOnly?: boolean;
    group: ViewGroup;
    isActive: boolean;
    onSelect: () => void;
}

function SortableViewGroup({ group, isActive, onSelect, readOnly = false }: SortableViewGroupProps) {
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
        id: group.id,
        disabled: readOnly,
    });

    return (
        <div
            ref={setNodeRef}
            style={{
                transform: CSS.Translate.toString(transform),
                transition,
                opacity: isDragging ? 0.6 : 1,
            }}
            className={classNames(
                groupChromeClassName,
                isActive
                    ? 'bg-accent-soft-primary text-accent-primary'
                    : 'text-fg-secondary hover:bg-hover-subtle hover:text-fg-default',
            )}
        >
            <button
                type="button"
                ref={setActivatorNodeRef}
                {...attributes}
                {...listeners}
                role="tab"
                aria-selected={isActive}
                title={`${group.title}. Drag to reorder.`}
                className={classNames(
                    groupTriggerClassName,
                    isActive ? 'font-bold' : 'group-hover:text-fg-default',
                    isDragging ? 'cursor-grabbing' : 'cursor-pointer',
                )}
                onClick={onSelect}
            >
                <span className="min-w-0 flex-1 truncate">{group.title}</span>
                <span className="min-w-4 shrink-0 text-center text-label text-fg-secondary">{group.views.length}</span>
            </button>
        </div>
    );
}

interface ViewGroupBarProps {
    readOnly?: boolean;
    groups: ViewGroup[];
    activeGroupId: string | null;
    onSelectGroup: (group: ViewGroup) => void | Promise<void>;
    onReorderGroups: (event: DragEndEvent) => void | Promise<void>;
    onCreateGroup: () => void;
    actions?: ReactNode;
}

export default function ViewGroupBar({
    readOnly = false,
    groups,
    activeGroupId,
    onSelectGroup,
    onReorderGroups,
    onCreateGroup,
    actions,
}: ViewGroupBarProps) {
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );

    return (
        <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-subtle p-1">
            <div className="min-w-0 flex-1 basis-40">
                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    modifiers={[restrictToHorizontalAxis]}
                    autoScroll={false}
                    onDragEnd={(event) => void onReorderGroups(event)}
                >
                    <div className="flex items-center gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        <SortableContext
                            items={groups.map((group) => group.id)}
                            strategy={horizontalListSortingStrategy}
                        >
                            <div role="tablist" aria-label="View groups" className="flex shrink-0 items-center gap-1">
                                {groups.map((group) => (
                                    <SortableViewGroup
                                        readOnly={readOnly}
                                        key={group.id}
                                        group={group}
                                        isActive={group.id === activeGroupId}
                                        onSelect={() => void onSelectGroup(group)}
                                    />
                                ))}
                            </div>
                        </SortableContext>
                        <Button
                            type="button"
                            disabled={readOnly}
                            aria-label="New view group"
                            variant="ghost"
                            size="icon"
                            className="min-h-11 min-w-11 shrink-0"
                            onClick={onCreateGroup}
                        >
                            <Icon.Plus className="size-4 shrink-0" />
                        </Button>
                    </div>
                </DndContext>
            </div>
            {actions ? <div className="ml-auto flex shrink-0 items-center gap-1">{actions}</div> : null}
        </div>
    );
}
