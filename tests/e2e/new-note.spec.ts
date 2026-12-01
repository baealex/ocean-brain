import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { collectRuntimeErrors } from './helpers/runtime-errors';

test.describe.configure({ mode: 'default' });

const noteTitle = 'Uninterrupted note';
const savedBody = 'First line keeps going';

const signIn = async (page: Page) => {
    await page.goto('/');
    await page.getByLabel('Password').fill('e2e-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/');
};

test('typing continues across the first autosave and appears in Notes', async ({ page }) => {
    const runtimeErrors = collectRuntimeErrors(page);
    const editor = page.locator('.bn-editor[contenteditable="true"]');
    await signIn(page);
    await page.getByRole('button', { name: /Open a new note/ }).click();
    await expect(page.getByRole('textbox', { name: 'Note title' })).toBeFocused();
    await page.keyboard.type(noteTitle);
    await page.keyboard.press('Enter');
    await page.keyboard.type('First line');
    await expect(page).toHaveURL((url) => /^\/[^/]+$/.test(url.pathname) && url.pathname !== '/new');

    await page.keyboard.type(' keeps going');

    await expect(editor).toContainText(savedBody);
    await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Notes' }).click();
    const results = page.getByRole('region', { name: 'Note results' });
    await expect(results.getByRole('link', { name: noteTitle, exact: true })).toBeVisible();
    await expect(results.getByText(savedBody, { exact: true })).toBeVisible();
    expect(runtimeErrors).toEqual([]);
});

test('leaving an empty draft keeps a fresh server empty', async ({ page }) => {
    const runtimeErrors = collectRuntimeErrors(page);
    await signIn(page);
    await page.getByRole('button', { name: /Open a new note/ }).click();
    await expect(page.getByRole('textbox', { name: 'Note title' })).toBeFocused();

    const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
    await navigation.getByRole('link', { name: 'Notes' }).click();
    await expect(page.getByRole('heading', { name: 'No notes yet' })).toBeVisible();
    await navigation.getByRole('link', { name: 'Search', exact: true }).click();
    await page.getByRole('searchbox', { name: 'Search notes' }).fill(savedBody);
    await page.getByRole('button', { name: 'Search', exact: true }).click();

    await expect(page.getByText('0 results', { exact: true })).toBeVisible();
    expect(runtimeErrors).toEqual([]);
});
