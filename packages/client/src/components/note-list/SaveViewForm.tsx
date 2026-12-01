import { useEffect, useState } from 'react';
import { ModalActionRow } from '~/components/shared';
import { Button, Input, Label, Text } from '~/components/ui';

const NEW_GROUP = '__new_group__';

interface SaveViewFormProps {
    workspaceName: string;
    groups: { id: string; title: string }[];
    groupsLoading: boolean;
    busy: boolean;
    onClose: () => void;
    onSubmit: (input: { title: string; groupId: string | null }) => void;
}

export default function SaveViewForm({
    workspaceName,
    groups,
    groupsLoading,
    busy,
    onClose,
    onSubmit,
}: SaveViewFormProps) {
    const [title, setTitle] = useState('');
    const [groupId, setGroupId] = useState(NEW_GROUP);
    const firstGroupId = groups[0]?.id;

    useEffect(() => {
        setGroupId(firstGroupId ?? NEW_GROUP);
    }, [firstGroupId]);

    return (
        <div className="grid gap-4">
            <form
                id="note-list-view-form"
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (title.trim() && !busy && !groupsLoading)
                        onSubmit({ title: title.trim(), groupId: groupId === NEW_GROUP ? null : groupId });
                }}
            >
                <div className="flex flex-col gap-2">
                    <Label htmlFor="note-list-view-title" size="md">
                        View name
                    </Label>
                    <Input
                        id="note-list-view-title"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        placeholder="For example, Recent tasks"
                        maxLength={60}
                        autoFocus
                    />
                </div>
                <fieldset className="min-w-0" disabled={groupsLoading || busy}>
                    <legend className="mb-1.5 text-sm font-medium text-fg-default">
                        View group in {workspaceName}
                    </legend>
                    {groupsLoading ? (
                        <Text as="p" variant="meta" role="status">
                            Loading view groups…
                        </Text>
                    ) : (
                        <div className="grid max-h-36 gap-0.5 overflow-y-auto">
                            {[...groups, { id: NEW_GROUP, title: 'New group “Saved lists”' }].map((group) => (
                                <label
                                    className="flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-1 text-sm hover:bg-hover-subtle"
                                    key={group.id}
                                >
                                    <input
                                        type="radio"
                                        name="note-list-view-group"
                                        value={group.id}
                                        checked={group.id === groupId}
                                        onChange={() => setGroupId(group.id)}
                                        className="size-4 shrink-0 accent-cta"
                                    />
                                    <span className="min-w-0 break-words">{group.title}</span>
                                </label>
                            ))}
                        </div>
                    )}
                </fieldset>
                <Text as="p" variant="meta" tone="tertiary">
                    The view keeps the current scope, filters, and sorting. It is saved to the Views page of{' '}
                    {workspaceName}.
                </Text>
            </form>

            <ModalActionRow>
                <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                    Cancel
                </Button>
                <Button
                    type="submit"
                    size="sm"
                    form="note-list-view-form"
                    disabled={!title.trim() || busy || groupsLoading}
                >
                    Save view
                </Button>
            </ModalActionRow>
        </div>
    );
}
