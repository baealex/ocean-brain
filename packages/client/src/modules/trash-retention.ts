export const TRASH_RETENTION_DAYS = 30;

const DAY_MS = 86_400_000;

export const getTrashDaysLeft = (deletedAt: string, now = Date.now()) =>
    Math.max(0, Math.ceil((new Date(deletedAt).getTime() + TRASH_RETENTION_DAYS * DAY_MS - now) / DAY_MS));
