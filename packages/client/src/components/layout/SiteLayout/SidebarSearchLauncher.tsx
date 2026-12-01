import { useLocation, useNavigate } from '@tanstack/react-router';
import classNames from 'classnames';

import * as Icon from '~/components/icon';
import { Text } from '~/components/ui';
import { getSearchShortcutLabel } from '~/modules/keyboard-shortcuts';
import { SEARCH_ROUTE } from '~/modules/url';
import { useWorkspace } from '~/store/workspace';

const launcherClassName =
    'focus-ring-soft flex min-h-10 w-full items-center justify-between gap-2 rounded-md border px-3 text-left outline-none transition-colors';
const launcherIdleClassName = 'border-border-subtle bg-elevated text-fg-default hover:border-border-secondary';
const launcherCurrentClassName = 'border-transparent bg-accent-soft-primary text-accent-primary';

const SidebarSearchLauncher = () => {
    const navigate = useNavigate();
    const { scopeSearch } = useWorkspace();
    const isCurrent = useLocation({ select: (location) => location.pathname === SEARCH_ROUTE });
    const searchShortcutLabel = getSearchShortcutLabel();
    const handleOpen = () => {
        navigate({
            to: SEARCH_ROUTE,
            search: {
                ...scopeSearch,
                query: '',
                page: 1,
                mode: 'hybrid',
            },
        });
    };

    return (
        <button
            type="button"
            className={classNames(launcherClassName, isCurrent ? launcherCurrentClassName : launcherIdleClassName)}
            aria-label="Open detailed search"
            aria-keyshortcuts="Meta+K Control+K"
            aria-current={isCurrent ? 'page' : undefined}
            onClick={handleOpen}
        >
            <span className="flex min-w-0 items-center gap-2">
                <Icon.Search aria-hidden="true" className="size-4 shrink-0" weight={isCurrent ? 'fill' : 'bold'} />
                <Text as="span" variant="meta" weight="bold" tone="current">
                    Search
                </Text>
            </span>
            <span className="shrink-0 text-label text-fg-tertiary">{searchShortcutLabel}</span>
        </button>
    );
};

export default SidebarSearchLauncher;
