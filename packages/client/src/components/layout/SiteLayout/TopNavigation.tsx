import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { fetchIntegrations } from '~/apis/integration.api';
import { fetchNavigationSettings } from '~/apis/navigation-settings.api';
import * as Icon from '~/components/icon';
import { Text } from '~/components/ui';
import { getSearchShortcutLabel } from '~/modules/keyboard-shortcuts';
import {
    integrationMenuId,
    isCoreMenuVisible,
    isIntegrationMenuVisible,
    orderNavigationItems,
} from '~/modules/navigation-preferences';
import { queryKeys } from '~/modules/query-key-factory';
import { HOME_ROUTE, INTEGRATION_ROUTE, SEARCH_ROUTE } from '~/modules/url';
import { useWorkspace } from '~/store/workspace';
import { CORE_NAVIGATION_ITEMS } from './navigation-items';

const revealLink = (link: HTMLAnchorElement | null) => {
    if (typeof link?.scrollIntoView === 'function') {
        link.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
};

const TopNavigation = () => {
    const { scopeSearch } = useWorkspace();
    const [isOpen, setIsOpen] = useState(false);
    const navigationRef = useRef<HTMLElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const pathname = useLocation({ select: (location) => location.pathname });
    const searchShortcutLabel = getSearchShortcutLabel();
    const { data: settings } = useQuery({
        queryKey: queryKeys.navigation.settings(),
        queryFn: fetchNavigationSettings,
    });
    const { data: integrations = [] } = useQuery({
        queryKey: queryKeys.integrations.list(),
        queryFn: fetchIntegrations,
    });
    const items = orderNavigationItems(
        [
            ...CORE_NAVIGATION_ITEMS.filter((item) => isCoreMenuVisible(item.id, settings?.preferences)),
            ...integrations.filter(isIntegrationMenuVisible).map((integration) => ({
                id: integrationMenuId(integration.id),
                name: integration.manifest.name,
                path: INTEGRATION_ROUTE,
                icon: Icon.LinkIcon,
                integration,
            })),
        ],
        settings?.preferences?.order,
    );
    const getItemPath = (item: (typeof items)[number]) =>
        'integration' in item ? `/integrations/${encodeURIComponent(item.integration.id)}` : item.path;
    const isItemActive = (path: string) =>
        pathname === path || (path !== HOME_ROUTE && pathname.startsWith(`${path}/`));
    const activeItemId = items.find((item) => isItemActive(getItemPath(item)))?.id;
    const revealedItemId = activeItemId ?? items.find((item) => item.path === SEARCH_ROUTE)?.id;
    const revealedLinkRef = useRef<HTMLAnchorElement>(null);

    useEffect(() => {
        if (activeItemId) {
            revealLink(revealedLinkRef.current);
        }
    }, [activeItemId, pathname]);

    useEffect(() => {
        if (!activeItemId) {
            revealLink(revealedLinkRef.current);
        }
    }, [activeItemId]);

    useEffect(() => {
        if (!isOpen) return;
        const dismiss = (event: PointerEvent) => {
            if (!navigationRef.current?.contains(event.target as Node)) setIsOpen(false);
        };
        const handleKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
                triggerRef.current?.focus();
            }
        };
        document.addEventListener('pointerdown', dismiss);
        document.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('pointerdown', dismiss);
            document.removeEventListener('keydown', handleKey);
        };
    }, [isOpen]);

    return (
        <nav ref={navigationRef} aria-label="Primary navigation" className="relative min-w-0 flex-1">
            <button
                ref={triggerRef}
                type="button"
                aria-label="Choose page"
                aria-expanded={isOpen}
                aria-controls="primary-navigation-items"
                className="focus-ring-soft flex min-h-10 w-full items-center justify-between gap-2 rounded-md bg-muted px-3 text-sm font-bold text-fg-default min-[1000px]:hidden"
                onClick={() => setIsOpen((open) => !open)}
            >
                {items.find((item) => item.id === activeItemId)?.name ?? 'Note'}
                <Icon.ChevronDown aria-hidden="true" className="size-3.5 text-fg-secondary" />
            </button>
            <div id="primary-navigation-items" className="primary-navigation-items" data-open={isOpen}>
                {items.map((item) => {
                    const connectionId = 'integration' in item ? item.integration.id : undefined;
                    const isActive = item.id === activeItemId;
                    const shortcut = item.path === SEARCH_ROUTE ? searchShortcutLabel : undefined;

                    return (
                        <Link
                            key={item.id}
                            ref={item.id === revealedItemId ? revealedLinkRef : undefined}
                            to={item.path}
                            search={scopeSearch}
                            params={connectionId ? { connectionId } : undefined}
                            aria-current={isActive ? 'page' : undefined}
                            aria-keyshortcuts={shortcut ? 'Meta+K Control+K' : undefined}
                            title={
                                shortcut
                                    ? `${item.name} (${shortcut})`
                                    : 'integration' in item
                                      ? item.integration.manifest.description
                                      : undefined
                            }
                            className="primary-navigation-link focus-ring-soft outline-none"
                            onClick={() => {
                                if (!isOpen) return;
                                setIsOpen(false);
                                triggerRef.current?.focus();
                            }}
                        >
                            <item.icon
                                aria-hidden="true"
                                className="size-4 min-[1000px]:hidden"
                                weight={isActive ? 'fill' : 'regular'}
                            />
                            <Text as="span" variant="meta" tone="current" weight={isActive ? 'bold' : 'regular'}>
                                {item.name}
                            </Text>
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
};

export default TopNavigation;
