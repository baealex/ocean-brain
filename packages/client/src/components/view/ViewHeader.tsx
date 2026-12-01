import type { ReactNode } from 'react';
import * as Icon from '~/components/icon';
import type { ViewDisplayType } from '~/models/view.model';
import { getViewDisplayTypeLabel } from '~/modules/view-dashboard';

const displayIcons = {
    list: Icon.ListBullets,
    table: Icon.Table,
    board: Icon.Grid,
    calendar: Icon.Calendar,
};

interface ViewHeaderProps {
    title: string;
    displayType: ViewDisplayType;
    summary?: ReactNode;
    controls?: ReactNode;
    actions: ReactNode;
    dragHandle?: ReactNode;
}

const ViewHeader = ({ title, displayType, summary, controls, actions, dragHandle }: ViewHeaderProps) => {
    const DisplayIcon = displayIcons[displayType];

    return (
        <div className="view-header-container">
            <header className="view-header">
                <div className="view-header-title flex min-w-0 items-center gap-2">
                    {dragHandle ? <div className="-ml-2 shrink-0">{dragHandle}</div> : null}
                    <DisplayIcon aria-hidden="true" className="size-4 shrink-0 text-fg-tertiary" />
                    <span className="sr-only">{getViewDisplayTypeLabel(displayType)}</span>
                    <h3 className="min-w-0 break-words text-lg font-bold leading-7 tracking-[-0.01em] text-fg-default">
                        {title}
                    </h3>
                </div>
                {summary || controls ? (
                    <div className="view-header-details">
                        {summary ? (
                            <div className="view-header-summary min-w-0 text-meta text-fg-tertiary">{summary}</div>
                        ) : null}
                        {controls ? (
                            <div className="view-header-controls flex min-w-0 items-center gap-1">{controls}</div>
                        ) : null}
                    </div>
                ) : null}
                <div className="view-header-actions flex shrink-0 items-center gap-1">{actions}</div>
            </header>
        </div>
    );
};

export default ViewHeader;
