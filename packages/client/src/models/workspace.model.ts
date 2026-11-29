import type { NoteProperty, NotePropertyValueType } from './note.model';

export interface Workspace {
    id: string;
    name: string;
    archivedAt: string | null;
    /** Whether this workspace's notes appear in the combined note list. */
    includedInAll: boolean;
    createdAt: string;
    updatedAt: string;
}

export type WorkspaceScope =
    /** `listedOnly` leaves out workspaces that are archived or hidden from the combined list. */
    { kind: 'all'; listedOnly?: boolean } | { kind: 'workspace'; workspaceId: string };
export interface PropertyWorkspaceMapping {
    sourceKey: string;
    targetKey: string;
}
export interface WorkspaceMovePreview {
    noteId: string;
    expectedUpdatedAt: string;
    sourceWorkspace: Workspace;
    targetWorkspace: Workspace;
    sourceProperties: NoteProperty[];
    targetProperties: Array<{
        key: string;
        name: string;
        valueType: NotePropertyValueType;
        options: Array<{ id: string; value: string; label: string }>;
    }>;
    templateViews: Array<{ id: string; title: string }>;
}
