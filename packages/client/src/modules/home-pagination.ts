export const HOME_DEFAULT_LIMIT = 28;
export const HOME_COMPACT_BATCH_SIZE = 12;
export const HOME_LIMIT_OPTIONS = [HOME_DEFAULT_LIMIT, 50, 100] as const;

export type HomeLimit = (typeof HOME_LIMIT_OPTIONS)[number];
