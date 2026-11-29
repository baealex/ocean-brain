import type { Note } from '~/models/note.model';
import type { View } from '~/models/view.model';
import { validateWorkspaceId } from '../workspace-scope';
import type { LocalDemoState, LocalGraphVariables } from './types';

export const localWorkspace = (state: LocalDemoState, value: unknown, writable = false) => {
    const id = validateWorkspaceId(value);
    const workspace = state.workspaces?.find((workspace) => workspace.id === id);
    if (!workspace && (state.workspaces || id !== '1')) throw new Error('This workspace no longer exists.');
    if (writable && workspace?.archivedAt)
        throw new Error('Unarchive this workspace before changing its notes or settings.');
    return id;
};

export const localScopeId = (state: LocalDemoState, variables: LocalGraphVariables): string | null => {
    const scope = variables.scope;
    if (scope == null) return null;
    if (typeof scope !== 'object' || !('kind' in scope)) throw new Error('Choose all notes or one workspace.');
    const id = 'workspaceId' in scope ? scope.workspaceId : undefined;
    if (scope.kind === 'all' && id == null) return null;
    if (scope.kind === 'workspace') return localWorkspace(state, id);
    throw new Error('Choose all notes or one workspace.');
};

export const localScopedNotes = (state: LocalDemoState, variables: LocalGraphVariables): Note[] => {
    const id = localScopeId(state, variables);
    if (id !== null) return state.notes.filter((note) => (note.workspaceId ?? '1') === id);
    const scope = variables.scope;
    if (typeof scope !== 'object' || scope === null || !('listedOnly' in scope) || scope.listedOnly !== true)
        return state.notes;
    const combined = localCombinedWorkspaceIds(state);
    return state.notes.filter((note) => combined.has(note.workspaceId ?? '1'));
};

export const localViewWorkspace = (state: LocalDemoState, value: unknown = '1') => {
    const id = localWorkspace(state, value);
    const groups = state.viewWorkspace.groups
        .filter((group) => (group.workspaceId ?? '1') === id)
        .sort((a, b) => a.order - b.order);
    const selected = state.viewActiveGroupIds?.[id] ?? (id === '1' ? state.viewWorkspace.activeGroupId : null);
    return {
        groups,
        activeGroupId: groups.some((group) => group.id === selected) ? selected : (groups[0]?.id ?? null),
    };
};

const DAY_MS = 24 * 60 * 60 * 1000;
const toTime = (value: string) => (Number.isFinite(Number(value)) ? Number(value) : Date.parse(value));

/** Workspaces the combined note list shows: not opted out and not archived. */
export const localCombinedWorkspaceIds = (state: LocalDemoState) =>
    new Set(
        state.workspaces
            .filter((workspace) => workspace.includedInAll !== false && !workspace.archivedAt)
            .map((workspace) => workspace.id),
    );

export const localNoteMatchesConditions = (
    note: Note,
    conditions: { query?: string; pinned?: boolean; updatedWithinDays?: number | null },
) => {
    const text = `${note.title} ${note.content}`.toLowerCase();
    const words = (conditions.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);

    return (
        words.every((word) =>
            word.startsWith('-') && word.length > 1 ? !text.includes(word.slice(1)) : text.includes(word),
        ) &&
        (!conditions.pinned || note.pinned) &&
        (!conditions.updatedWithinDays || toTime(note.updatedAt) >= Date.now() - conditions.updatedWithinDays * DAY_MS)
    );
};

export const localViewNotes = (state: LocalDemoState, view: View) => {
    const combined = view.allWorkspaces ? localCombinedWorkspaceIds(state) : null;

    return {
        ...state,
        notes: state.notes.filter(
            (note) =>
                (combined
                    ? combined.has(note.workspaceId ?? '1')
                    : (note.workspaceId ?? '1') === (view.workspaceId ?? '1')) &&
                localNoteMatchesConditions(note, view),
        ),
    };
};
