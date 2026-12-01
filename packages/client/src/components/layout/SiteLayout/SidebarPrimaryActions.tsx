import { useNavigate } from '@tanstack/react-router';
import * as Icon from '~/components/icon';
import { Text } from '~/components/ui';
import { NEW_NOTE_ID, NOTE_ROUTE } from '~/modules/url';
import { useWorkspace } from '~/store/workspace';

const rootClassName = 'px-3 pt-5 pb-2';
const captureButtonClassName =
    'focus-ring-soft flex min-h-10 w-full items-center gap-2 cta-surface rounded-md bg-cta px-3 text-left text-fg-on-filled outline-none transition-colors hover:bg-cta-hover disabled:opacity-50';

const SidebarPrimaryActions = () => {
    const navigate = useNavigate();
    const { activeWorkspace } = useWorkspace();

    return (
        <div className={rootClassName}>
            <button
                type="button"
                className={captureButtonClassName}
                aria-label="Capture · Open a new note"
                disabled={Boolean(activeWorkspace?.archivedAt)}
                onClick={() => void navigate({ to: NOTE_ROUTE, params: { id: NEW_NOTE_ID } })}
            >
                <Icon.Plus aria-hidden="true" className="size-4" weight="bold" />
                <Text variant="meta" weight="bold" tone="current">
                    Capture
                </Text>
            </button>
        </div>
    );
};

export default SidebarPrimaryActions;
