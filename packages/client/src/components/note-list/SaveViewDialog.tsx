import { useEffect, useState } from 'react';
import { ModalActionRow } from '~/components/shared';
import { Button, Input, Label, Modal, Select, SelectItem, Text } from '~/components/ui';

const NEW_GROUP = '__new_group__';

interface SaveViewDialogProps {
    open: boolean;
    /** Where the view will appear, for example "Task". */
    workspaceName: string;
    groups: { id: string; title: string }[];
    groupsLoading: boolean;
    busy: boolean;
    onClose: () => void;
    /** `groupId` is `null` when the view should go into a newly created group. */
    onSubmit: (input: { title: string; groupId: string | null }) => void;
}

export default function SaveViewDialog({
    open,
    workspaceName,
    groups,
    groupsLoading,
    busy,
    onClose,
    onSubmit,
}: SaveViewDialogProps) {
    const [title, setTitle] = useState('');
    const [groupId, setGroupId] = useState(NEW_GROUP);
    const firstGroupId = groups[0]?.id;

    useEffect(() => {
        if (open) setTitle('');
    }, [open]);

    useEffect(() => {
        if (open) setGroupId(firstGroupId ?? NEW_GROUP);
    }, [open, firstGroupId]);

    return (
        <Modal isOpen={open} onClose={onClose} variant="form" className="sm:max-w-[440px]">
            <Modal.Header title="Save as view" onClose={onClose} />
            <Modal.Body>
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
                    <div className="flex flex-col gap-2">
                        <Text id="note-list-view-group-label" as="span" variant="meta" weight="medium">
                            View group in {workspaceName}
                        </Text>
                        <Select
                            value={groupId}
                            aria-labelledby="note-list-view-group-label"
                            onValueChange={setGroupId}
                            disabled={groupsLoading}
                        >
                            {groups.map((group) => (
                                <SelectItem key={group.id} value={group.id}>
                                    {group.title}
                                </SelectItem>
                            ))}
                            <SelectItem value={NEW_GROUP}>New group “Saved lists”</SelectItem>
                        </Select>
                    </div>
                    <Text as="p" variant="meta" tone="tertiary">
                        The view keeps the current scope, filters, and sorting. It is saved to the Views page of{' '}
                        {workspaceName}.
                    </Text>
                </form>
            </Modal.Body>
            <Modal.Footer>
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
            </Modal.Footer>
        </Modal>
    );
}
