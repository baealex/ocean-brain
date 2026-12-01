import { expect, test } from './fixtures';

for (const width of [1280, 768]) {
    test(`empty note previews collapse and card footers align at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        let contentPreview = '';
        const noteDate = String(Date.UTC(2026, 0, 1));
        await page.route('**/graphql', async (route) => {
            if (!route.request().postDataJSON()?.query?.includes('query FetchNoteList')) {
                await route.continue();
                return;
            }

            const notes = ['Empty note', 'Body note'].map((title, index) => ({
                id: String(index + 1),
                workspaceId: '1',
                title,
                contentPreview: index === 0 ? '  ' : contentPreview,
                pinned: false,
                createdAt: noteDate,
                updatedAt: noteDate,
                tags: index === 0 ? [{ id: '1', name: '@journal' }] : [],
            }));
            await route.fulfill({ json: { data: { noteList: { totalCount: notes.length, notes } } } });
        });
        await page.goto('/');
        await page.getByLabel('Password').fill('e2e-password');
        await page.getByRole('button', { name: 'Sign in' }).click();
        const cards = page.getByRole('region', { name: 'Note results' }).getByRole('article');
        await expect(cards).toHaveCount(2);
        await expect(cards.first().getByRole('link', { name: '@journal' })).toBeVisible();
        const emptyBounds = await cards.first().boundingBox();

        contentPreview = 'These are the note’s own words, long enough to fill both preview lines in this card.';
        await page.reload();
        await expect(cards.nth(1).getByText(contentPreview)).toBeVisible();
        const mixedBounds = await cards.first().boundingBox();
        const bodyBounds = await cards.nth(1).boundingBox();
        const emptyFooter = await cards.first().locator('time').boundingBox();
        const bodyFooter = await cards.nth(1).locator('time').boundingBox();

        if (!emptyBounds || !mixedBounds || !bodyBounds || !emptyFooter || !bodyFooter) {
            throw new Error('Note cards and their update times must be visible');
        }
        expect(mixedBounds.height).toBeGreaterThanOrEqual(emptyBounds.height + 40);
        expect(mixedBounds.y).toBeCloseTo(bodyBounds.y, 0);
        expect(emptyFooter.y).toBeCloseTo(bodyFooter.y, 0);
    });
}
