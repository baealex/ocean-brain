import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { collectRuntimeErrors } from './helpers/runtime-errors';

const PHONE_VIEWPORT = { width: 390, height: 844 };

const signIn = async (page: Page) => {
    await page.goto('/');
    await page.getByLabel('Password').fill('e2e-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/');
};

const typeNoteText = async (page: Page) => {
    await page.goto('/new');
    const editor = page.locator('.bn-editor[contenteditable="true"]');
    await editor.click();
    await page.keyboard.type('Phone sized note');

    return editor.getByText('Phone sized note').evaluate((element) => element.getBoundingClientRect().left);
};

const hasCoarsePointer = (page: Page) => page.evaluate(() => window.matchMedia('(pointer: coarse)').matches);

test.describe('touch phone', () => {
    test.use({ viewport: PHONE_VIEWPORT, hasTouch: true, isMobile: true });

    test('home display settings stay beside the trigger without shifting the results', async ({ page }) => {
        const runtimeErrors = collectRuntimeErrors(page);
        await signIn(page);
        const settings = page.getByRole('dialog', { name: 'Sort and display' });
        const sort = page.getByRole('button', { name: 'Sort and display settings' });
        const results = page.getByRole('status').filter({ hasText: /^\d+ notes?$/ });
        await expect(results).toBeVisible();
        const initialTop = (await results.boundingBox())?.y;

        await expect(settings).toBeHidden();
        await sort.click();
        await expect(settings.getByRole('checkbox', { name: 'Pinned First' })).toBeVisible();
        await expect(settings.getByRole('radio', { name: 'Updated' })).toBeChecked();
        expect((await results.boundingBox())?.y).toBe(initialTop);

        await page.keyboard.press('Escape');
        await expect(settings).toBeHidden();
        await expect(sort).toBeFocused();

        await page.getByRole('button', { name: 'Filters', exact: true }).click();
        const filters = page.getByRole('dialog', { name: 'Note filters' });
        const updated = filters.getByRole('button', { name: /^Updated/ });
        await updated.click();
        await expect(filters.getByRole('button', { name: 'Last 7 days' })).toBeVisible();
        await expect(updated).toBeHidden();
        await expect(page.getByRole('menu')).toHaveCount(0);
        await filters.getByRole('button', { name: 'Back to filters' }).click();
        await expect(updated).toBeFocused();
        expect(runtimeErrors).toEqual([]);
    });

    test('note text starts close to the left edge', async ({ page }) => {
        const runtimeErrors = collectRuntimeErrors(page);
        await signIn(page);
        await page.goto('/new');
        expect(await hasCoarsePointer(page)).toBe(true);

        const left = await typeNoteText(page);

        expect(left).toBeGreaterThanOrEqual(8);
        expect(left).toBeLessThanOrEqual(32);
        expect(runtimeErrors).toEqual([]);
    });
});

test.describe('narrow window with a mouse', () => {
    test.use({ viewport: PHONE_VIEWPORT });

    test('note text keeps the side menu gutter', async ({ page }) => {
        const runtimeErrors = collectRuntimeErrors(page);
        await signIn(page);
        await page.goto('/new');
        expect(await hasCoarsePointer(page)).toBe(false);

        const left = await typeNoteText(page);

        expect(left).toBeGreaterThanOrEqual(54);
        expect(runtimeErrors).toEqual([]);
    });

    test('the page keeps scrollbar space only on wide screens', async ({ page }) => {
        const runtimeErrors = collectRuntimeErrors(page);
        await signIn(page);
        const scrollbarGutter = () => page.locator('main').first().evaluate((element) => getComputedStyle(element).scrollbarGutter);

        expect(await scrollbarGutter()).toBe('auto');
        await page.setViewportSize({ width: 1280, height: 844 });
        expect(await scrollbarGutter()).toBe('stable');
        expect(runtimeErrors).toEqual([]);
    });
});
