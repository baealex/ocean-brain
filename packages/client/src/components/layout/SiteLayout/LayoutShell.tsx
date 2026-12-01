import { useLocation } from '@tanstack/react-router';
import classNames from 'classnames';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';

import * as Icon from '~/components/icon';
import { RestoreParentScroll } from '~/components/shared';

import GlobalSearchShortcut from './GlobalSearchShortcut';

const sidebarClassName =
    'fixed inset-x-0 bottom-0 top-16 z-[1002] w-full overflow-y-auto bg-[var(--sidebar-bg)] p-1 pb-8 sm:w-72 min-[1000px]:static min-[1000px]:visible min-[1000px]:w-[248px] min-[1000px]:shrink-0 min-[1000px]:translate-x-0 min-[1000px]:pb-4 min-[1000px]:shadow-[inset_-1px_0_0_var(--sidebar-border)]';
const contentClassName =
    'min-w-0 max-w-full grow shrink-0 px-4 pt-5 pb-[calc(2rem+env(safe-area-inset-bottom))] min-[1000px]:px-6 min-[1000px]:pt-7';

interface LayoutShellProps {
    sidebar: ReactNode;
    topNavigation: ReactNode;
    mobileAction?: ReactNode;
    children?: ReactNode;
    contentMode?: 'page' | 'app';
}

const LayoutShell = ({ sidebar, topNavigation, mobileAction, children, contentMode = 'page' }: LayoutShellProps) => {
    const href = useLocation({ select: (location) => location.href });
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const sidebarRef = useRef<HTMLElement>(null);
    const toggleRef = useRef<HTMLButtonElement>(null);
    const sidebarId = 'site-layout-sidebar';

    useEffect(() => {
        setIsMenuOpen(false);
    }, [href]);

    useEffect(() => {
        const closeOnWideScreen = () => {
            if (window.innerWidth >= 1000) setIsMenuOpen(false);
        };
        window.addEventListener('resize', closeOnWideScreen);
        return () => window.removeEventListener('resize', closeOnWideScreen);
    }, []);

    useEffect(() => {
        if (!isMenuOpen) return;
        const sidebar = sidebarRef.current;
        const getControls = () =>
            Array.from(sidebar?.querySelectorAll<HTMLElement>('a, button, input') ?? []).filter(
                (element) => element.getClientRects().length > 0 && !element.hasAttribute('disabled'),
            );
        getControls()[0]?.focus();
        const handleKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsMenuOpen(false);
                toggleRef.current?.focus();
            }
            if (event.key === 'Tab') {
                const controls = getControls();
                const first = controls[0];
                const last = controls.at(-1);
                if (
                    first &&
                    last &&
                    ((event.shiftKey && document.activeElement === first) ||
                        (!event.shiftKey && document.activeElement === last))
                ) {
                    event.preventDefault();
                    (event.shiftKey ? last : first).focus();
                }
            }
        };
        document.addEventListener('keydown', handleKey);
        return () => document.removeEventListener('keydown', handleKey);
    }, [isMenuOpen]);

    return (
        <div className="flex h-dvh min-h-0 w-full overflow-hidden">
            <GlobalSearchShortcut />
            {isMenuOpen && (
                <button
                    type="button"
                    aria-label="Close sidebar"
                    className="fixed inset-0 z-[1001] bg-overlay min-[1000px]:hidden"
                    onClick={() => {
                        setIsMenuOpen(false);
                        toggleRef.current?.focus();
                    }}
                />
            )}
            <aside
                ref={sidebarRef}
                id={sidebarId}
                className={classNames(
                    sidebarClassName,
                    !isMenuOpen && 'max-[1000px]:invisible max-[1000px]:-translate-x-full',
                )}
            >
                {sidebar}
            </aside>
            <main
                className={classNames(
                    'flex h-full min-h-0 min-w-0 flex-1 flex-col overscroll-contain min-[1000px]:[scrollbar-gutter:stable]',
                    contentMode === 'app' ? 'overflow-hidden' : 'overflow-x-hidden overflow-y-auto',
                )}
            >
                <div className="sticky top-0 z-[1003] flex min-h-16 shrink-0 items-center gap-3 bg-[var(--topbar-bg)] px-4 backdrop-blur-md py-2 min-[1000px]:px-8">
                    <button
                        ref={toggleRef}
                        type="button"
                        className="focus-ring-soft flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-fg-secondary min-[1000px]:hidden"
                        aria-label="Toggle sidebar"
                        aria-controls={sidebarId}
                        aria-expanded={isMenuOpen}
                        onClick={() => setIsMenuOpen((prev) => !prev)}
                    >
                        {isMenuOpen ? (
                            <Icon.Close aria-hidden="true" className="size-5" />
                        ) : (
                            <Icon.Menu aria-hidden="true" className="size-5" />
                        )}
                    </button>
                    {topNavigation}
                    <div className="ml-auto min-[1000px]:hidden">{mobileAction}</div>
                </div>
                <div
                    className={
                        contentMode === 'app'
                            ? 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'
                            : contentClassName
                    }
                >
                    {children}
                </div>
                <RestoreParentScroll />
            </main>
        </div>
    );
};

export default LayoutShell;
