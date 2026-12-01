import type { ReactNode } from 'react';
import * as Icon from '~/components/icon';
import type { ViewDisplayType } from '~/models/view.model';

const displayIcons = {
    list: Icon.ListBullets,
    table: Icon.Table,
    board: Icon.Grid,
    calendar: Icon.Calendar,
};

interface ViewHeaderProps {
    title: string;
    displayType: ViewDisplayType;
    meta: ReactNode;
    actions: ReactNode;
    dragHandle?: ReactNode;
}

const ViewHeader = ({ title, displayType, meta, actions, dragHandle }: ViewHeaderProps) => {
    const DisplayIcon = displayIcons[displayType];

    return (
        <div className="view-header-container">
            <header className="view-header">
                <div className="view-header-main">
                    <div className="flex min-w-0 items-center gap-2">
                        {dragHandle ? <div className="-ml-2 shrink-0">{dragHandle}</div> : null}
                        <DisplayIcon aria-hidden="true" className="size-4 shrink-0 text-fg-secondary" />
                        <h3 className="min-w-0 break-words text-lg font-bold leading-7 tracking-[-0.01em] text-fg-default">
                            {title}
                        </h3>
                    </div>
                    <div className="view-header-meta flex min-w-0 flex-wrap items-center gap-2 text-meta text-fg-tertiary">
                        {meta}
                    </div>
                </div>
                <div className="view-header-actions flex shrink-0 items-center gap-1">{actions}</div>
            </header>
        </div>
    );
};

export default ViewHeader;
