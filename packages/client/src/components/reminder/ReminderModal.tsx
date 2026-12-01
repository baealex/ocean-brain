import dayjs from 'dayjs';
import { useEffect, useId, useState } from 'react';
import { Button, Modal, ModalActionRow } from '~/components/shared';
import { Input, Label, Text, Textarea, ToggleGroup, ToggleGroupItem } from '~/components/ui';

import type { Reminder } from '~/models/reminder.model';

type Priority = 'low' | 'medium' | 'high';

interface ReminderModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (date: Date, priority: Priority, content?: string) => Promise<boolean>;
    reminder?: Reminder;
    mode: 'create' | 'edit';
}

const priorityStyles: Record<Priority, { active: string; inactive: string }> = {
    low: {
        active: 'border-border-secondary bg-elevated text-fg-default',
        inactive: 'border-transparent bg-transparent text-fg-muted hover:bg-hover-subtle',
    },
    medium: {
        active: 'border-border-secondary bg-elevated text-fg-default',
        inactive: 'border-transparent bg-transparent text-fg-muted hover:bg-hover-subtle',
    },
    high: {
        active: 'border-border-secondary bg-elevated text-fg-default',
        inactive: 'border-transparent bg-transparent text-fg-muted hover:bg-hover-subtle',
    },
};

export default function ReminderModal({ isOpen, onClose, onSave, reminder, mode }: ReminderModalProps) {
    const dateInputId = useId();
    const [selectedDate, setSelectedDate] = useState<Date>(new Date());
    const [reminderPriority, setReminderPriority] = useState<Priority>('medium');
    const [reminderContent, setReminderContent] = useState<string>('');
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState<string>();

    useEffect(() => {
        setSaveError(undefined);
        if (isOpen && mode === 'edit' && reminder) {
            setSelectedDate(new Date(Number(reminder.reminderDate)));
            setReminderPriority(reminder.priority || 'medium');
            setReminderContent(reminder.content || '');
        } else if (isOpen && mode === 'create') {
            setSelectedDate(new Date());
            setReminderPriority('medium');
            setReminderContent('');
        }
    }, [isOpen, mode, reminder]);

    const handleSave = async () => {
        if (isSaving) return;
        setIsSaving(true);
        setSaveError(undefined);
        try {
            const success = await onSave(selectedDate, reminderPriority, reminderContent);
            if (success) onClose();
            else setSaveError('Could not save reminder. Try again.');
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : 'Could not save reminder. Try again.');
        } finally {
            setIsSaving(false);
        }
    };
    const handleClose = () => {
        if (!isSaving) onClose();
    };

    const getPriorityClassName = (priority: Priority) => {
        return reminderPriority === priority ? priorityStyles[priority].active : priorityStyles[priority].inactive;
    };

    return (
        <Modal isOpen={isOpen} onClose={handleClose} variant="form">
            <Modal.Header title={mode === 'create' ? 'Create Reminder' : 'Edit Reminder'} onClose={handleClose} />
            <Modal.Body>
                <div className="flex flex-col gap-3 sm:gap-4">
                    <div className="flex flex-col gap-2">
                        <Label htmlFor={dateInputId}>Date & Time</Label>
                        <Input
                            id={dateInputId}
                            type="datetime-local"
                            disabled={isSaving}
                            size="sm"
                            value={dayjs(selectedDate).format('YYYY-MM-DDTHH:mm')}
                            onChange={(e) => setSelectedDate(new Date(e.target.value))}
                        />
                    </div>

                    <div className="flex flex-col gap-2">
                        <Label>Content</Label>
                        <Textarea
                            disabled={isSaving}
                            size="sm"
                            placeholder="Enter reminder content (optional)"
                            value={reminderContent}
                            onChange={(e) => setReminderContent(e.target.value)}
                        />
                    </div>

                    <div className="flex flex-col gap-2">
                        <Label>Priority</Label>
                        <ToggleGroup
                            type="single"
                            disabled={isSaving}
                            variant="quiet"
                            value={reminderPriority}
                            onValueChange={(value: string) => value && setReminderPriority(value as Priority)}
                            className="gap-1.5 border-none rounded-[14px] bg-muted/70 p-1 sm:gap-2"
                        >
                            <ToggleGroupItem
                                value="low"
                                className={`flex-1 rounded-[10px] border ${getPriorityClassName('low')}`}
                            >
                                <Text as="span" weight="medium" tone="current">
                                    Low
                                </Text>
                            </ToggleGroupItem>
                            <ToggleGroupItem
                                value="medium"
                                className={`flex-1 rounded-[10px] border ${getPriorityClassName('medium')}`}
                            >
                                <Text as="span" weight="medium" tone="current">
                                    Medium
                                </Text>
                            </ToggleGroupItem>
                            <ToggleGroupItem
                                value="high"
                                className={`flex-1 rounded-[10px] border ${getPriorityClassName('high')}`}
                            >
                                <Text as="span" weight="medium" tone="current">
                                    High
                                </Text>
                            </ToggleGroupItem>
                        </ToggleGroup>
                    </div>
                </div>
                {saveError && (
                    <Text as="p" variant="meta" tone="error" role="alert" className="mt-3">
                        {saveError}
                    </Text>
                )}
            </Modal.Body>
            <Modal.Footer>
                <ModalActionRow>
                    <Button variant="ghost" size="sm" onClick={handleClose} disabled={isSaving}>
                        Cancel
                    </Button>
                    <Button variant="primary" size="sm" onClick={handleSave} isLoading={isSaving}>
                        {mode === 'create' ? 'Create' : 'Save'}
                    </Button>
                </ModalActionRow>
            </Modal.Footer>
        </Modal>
    );
}
