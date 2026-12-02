import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const TOTAL_NOTES = 60;
const NOTE_DATE = String(Date.UTC(2026, 0, 1));

interface MockOptions {
    failOnceAt?: number;
    beforeBatch?: (pagination: { limit: number; offset: number }) => Promise<void>;
}

const mockNotes = async (page: Page, options: MockOptions = {}) => {
    let unavailableOffset = options.failOnceAt;
    await page.route('**/graphql', async (route) => {
        const body = route.request().postDataJSON();
        if (!body?.query?.includes('query FetchNoteList')) {
            await route.continue();
            return;
        }

        const { filter, pagination } = body.variables;
        const { limit, offset } = pagination;
        await options.beforeBatch?.(pagination);
        if (offset === unavailableOffset) {
            unavailableOffset = undefined;
            await route.fulfill({ json: { errors: [{ message: 'Batch unavailable' }] } });
            return;
        }

        const totalCount = filter.query === 'Match' ? 1 : TOTAL_NOTES;
        const notes = Array.from({ length: Math.min(limit, Math.max(0, totalCount - offset)) }, (_, index) => ({
            id: String(offset + index + 1),
            workspaceId: '1',
            title: filter.query === 'Match' ? 'Matching note' : `Test note ${offset + index + 1}`,
            contentPreview: 'Sample text for the note card preview.',
            pinned: false,
            createdAt: NOTE_DATE,
            updatedAt: NOTE_DATE,
            tags: [],
        }));
        await route.fulfill({ json: { data: { noteList: { totalCount, notes } } } });
    });
};

const signIn = async (page: Page) => {
    await page.goto('/');
    await page.getByLabel('Password').fill('e2e-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
};

test('Notes appends batches as the user scrolls and retries the next batch in place', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 700 });
    await mockNotes(page, { failOnceAt: 28 });
    await signIn(page);

    const cards = page.getByRole('region', { name: 'Note results' }).getByRole('link');
    const scrollRoot = page.locator('main');
    const scrollToEnd = () => scrollRoot.evaluate((element) => (element.scrollTop = element.scrollHeight));
    await expect(cards).toHaveCount(28);
    const initialUrl = page.url();
    await scrollToEnd();
    await expect(page.getByText('Could not load more notes.')).toBeVisible();
    await expect(cards).toHaveCount(28);

    await page.getByRole('button', { name: 'Retry loading more notes' }).click();
    await expect(cards).toHaveCount(56);
    await expect(cards.first()).toHaveText('Test note 1');
    await expect(cards.last()).toHaveText('Test note 56');

    await scrollToEnd();
    await expect(cards).toHaveCount(TOTAL_NOTES);
    await expect(page.getByRole('button', { name: 'Load more notes' })).toHaveCount(0);
    await expect(page).toHaveURL(initialUrl);
});

test('Notes and search start at the first result from a legacy Notes page link', async ({ page }) => {
    await mockNotes(page);
    await signIn(page);

    const cards = page.getByRole('region', { name: 'Note results' }).getByRole('link');
    await expect(cards.first()).toHaveText('Test note 1');
    await page.goto('/?page=2&limit=50');
    await expect(cards).toHaveCount(50);
    await expect(cards.first()).toHaveText('Test note 1');
    await expect(page).toHaveURL(/[?&]page=2(&|$)/);

    await page.getByRole('searchbox', { name: 'Filter notes by words' }).fill('Match');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toHaveText('Matching note');
    await expect.poll(() => page.locator('main').evaluate((element) => element.scrollTop)).toBe(0);
});

test('Notes keeps smaller batches, distinct offsets, and visible cards when resizing', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const requestedPages: { limit: number; offset: number }[] = [];
    let resumeNextBatch = () => {};
    const nextBatch = new Promise<void>((resolve) => {
        resumeNextBatch = resolve;
    });

    await mockNotes(page, {
        async beforeBatch(pagination) {
            requestedPages.push(pagination);
            if (pagination.offset === 12) await nextBatch;
        },
    });
    await signIn(page);

    const cards = page.getByRole('region', { name: 'Note results' }).getByRole('link');
    const scrollRoot = page.locator('main');
    const scrollToEnd = () => scrollRoot.evaluate((element) => (element.scrollTop = element.scrollHeight));

    try {
        await expect(cards).toHaveCount(12);
        await scrollToEnd();
        await expect.poll(() => requestedPages).toEqual([{ limit: 12, offset: 0 }, { limit: 12, offset: 12 }]);
        await page.setViewportSize({ width: 768, height: 700 });
        await page.setViewportSize({ width: 390, height: 800 });
        await expect(cards).toHaveCount(12);
    } finally {
        resumeNextBatch();
    }

    await expect(cards).toHaveCount(24);
    await scrollRoot.evaluate((element) => (element.scrollTop = 0));
    await page.setViewportSize({ width: 768, height: 700 });
    await expect(cards).toHaveCount(24);

    const anchor = page.getByRole('region', { name: 'Note results' }).getByRole('link', { name: 'Test note 11', exact: true });
    await anchor.evaluate((element) => {
        const main = element.closest('main');
        if (main) main.scrollTop += element.getBoundingClientRect().top - 160;
    });
    await expect(anchor).toBeInViewport();
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(anchor).toBeInViewport();

    await scrollToEnd();
    await expect(cards).toHaveCount(36);
    await expect(cards.first()).toHaveText('Test note 1');
    await expect(cards.last()).toHaveText('Test note 36');
    expect(requestedPages).toEqual([
        { limit: 12, offset: 0 },
        { limit: 12, offset: 12 },
        { limit: 12, offset: 24 },
    ]);
});
