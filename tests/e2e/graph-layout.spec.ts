import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { collectRuntimeErrors } from './helpers/runtime-errors';

const selectedNoteId = (url: URL) => {
    const value = url.searchParams.get('selected');
    if (value === null) return null;
    try {
        return String(JSON.parse(value));
    } catch {
        return value;
    }
};

async function trackSelectedNode(page: Page) {
    await page.addInitScript(() => {
        const circles = new WeakMap<CanvasRenderingContext2D, { x: number; y: number; radius: number; scale: number }>();
        const selectedCores = new WeakMap<CanvasRenderingContext2D, { x: number; y: number; radius: number }>();
        const prototype = CanvasRenderingContext2D.prototype;
        const beginPath = prototype.beginPath;
        const arc = prototype.arc;
        const stroke = prototype.stroke;
        prototype.beginPath = function () {
            circles.delete(this);
            beginPath.call(this);
        };
        prototype.arc = function (x, y, radius, start, end, counterclockwise) {
            const width = this.canvas.getBoundingClientRect().width;
            if (width > 0) {
                const transform = this.getTransform();
                const ratio = this.canvas.width / width;
                const scale = Math.hypot(transform.a, transform.b) / ratio;
                circles.set(this, {
                    x: (transform.a * x + transform.c * y + transform.e) / ratio,
                    y: (transform.b * x + transform.d * y + transform.f) / ratio,
                    radius: radius * scale,
                    scale,
                });
            }
            arc.call(this, x, y, radius, start, end, counterclockwise);
        };
        prototype.stroke = function (path?: Path2D) {
            const circle = circles.get(this);
            const core = selectedCores.get(this);
            if (circle && Math.abs(this.lineWidth * circle.scale - 2) < 0.001) selectedCores.set(this, circle);
            if (circle && core && Math.abs(this.lineWidth * circle.scale - 1.5) < 0.001 &&
                Math.abs(circle.x - core.x) < 0.001 && Math.abs(circle.y - core.y) < 0.001 &&
                Math.abs(circle.radius - core.radius - 3) < 0.001) {
                this.canvas.dataset.selectedNode = JSON.stringify({
                    x: circle.x,
                    y: circle.y,
                    radius: circle.radius + this.lineWidth * circle.scale / 2,
                });
            }
            if (path) stroke.call(this, path);
            else stroke.call(this);
        };
    });
}

async function selectedNodePosition(canvas: Locator) {
    const value = await canvas.locator('canvas').first().getAttribute('data-selected-node');
    if (!value) throw new Error('Missing selected node drawing');
    return JSON.parse(value) as { x: number; y: number; radius: number };
}

async function expectAnchoredCard(canvas: Locator, selected: Locator) {
    await expect.poll(async () => {
        const map = await canvas.boundingBox();
        const card = await selected.locator('..').boundingBox();
        if (!map || !card) return Number.POSITIVE_INFINITY;
        const node = await selectedNodePosition(canvas);
        const right = node.x + node.radius + 12;
        const x = right + card.width <= map.width ? right : node.x - node.radius - 12 - card.width;
        const y = Math.max(8, Math.min(node.y - card.height / 2, map.height - card.height - 8));
        return Math.max(Math.abs(card.x - map.x - x), Math.abs(card.y - map.y - y));
    }).toBeLessThan(1);
    await expect(selected.locator('..')).toHaveCSS('opacity', '1');
}

async function graph(page: Page, query: string, variables: Record<string, unknown> = {}) {
    const csrf = (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')?.value;
    if (!csrf) throw new Error('Missing session CSRF token');
    const response = await page.request.post('/graphql', {
        headers: { 'x-xsrf-token': decodeURIComponent(csrf) },
        data: { query, variables },
    });
    const result = await response.json();
    expect(result.errors).toBeUndefined();
    return result.data;
}

async function seedGraph(page: Page) {
    await page.goto('/');
    await page.getByLabel('Password').fill('e2e-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/');
    const titles = ['주간 팀 미팅 — 12월 첫째 주', '지식관리 MOC', '독서 테마 — 집중과 습관', '독서 테마 — 소프트웨어 설계', '온보딩 리서치 인터뷰 정리', '가계부 — 11월'];
    const sizes = [12, 10, 6, 4, 3, 2];
    const workNotes = ['결제 모듈 리팩터링', '온보딩 화면 개선 기획', 'API 응답 속도 개선', '검색 랭킹 실험 설계', '장애 회고 — 11/12 결제 지연', '접근성 점검 체크리스트', '디자인 시스템 버튼 가이드', '고객 인터뷰 요약', '릴리스 체크리스트', '성능 측정 결과', '다음 스프린트 계획', '팀 회고'];
    const leafTitle = (area: number, index: number) => area === 0 ? workNotes[index] : `${titles[area]} 연결 ${index + 1}`;
    const leaves = await graph(page, `mutation { ${sizes.flatMap((size, area) => Array.from({ length: size }, (_, index) => `n${area}_${index}: createNote(note: { title: "${leafTitle(area, index)}", content: "[]" }) { id }`)).join('\n')} }`);
    let hubId = '';
    for (const [area, size] of sizes.entries()) {
        const content = JSON.stringify([{
            id: `area-${area}`,
            type: 'paragraph',
            content: Array.from({ length: size }, (_, index) => ({
                type: 'reference',
                props: { id: leaves[`n${area}_${index}`].id, title: leafTitle(area, index) },
            })),
            children: [],
        }]);
        const result = await graph(page, 'mutation($title: String!, $content: String!) { createNote(note: { title: $title, content: $content }) { id } }', { title: titles[area], content });
        if (area === 0) hubId = String(result.createNote.id);
    }
    await graph(page, 'mutation { createNote(note: { title: "연결 전 메모", content: "[]" }) { id } }');
    return { hubId, hubTitle: titles[0], connectedId: String(leaves.n0_11.id), connectedTitle: workNotes[11] };
}

for (const scenario of [
    { width: 1440, height: 900, theme: 'light' },
    { width: 1440, height: 900, theme: 'dark' },
    { width: 390, height: 844, theme: 'light' },
    { width: 390, height: 844, theme: 'dark' },
] as const) {
    test(`graph comes first at ${scenario.width}px in ${scenario.theme} mode`, async ({ page }, testInfo) => {
        const errors = collectRuntimeErrors(page);
        await page.setViewportSize({ width: scenario.width, height: scenario.height });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.addInitScript((theme) => localStorage.setItem('theme', theme), scenario.theme);
        const { hubId, hubTitle, connectedId, connectedTitle } = await seedGraph(page);
        await trackSelectedNode(page);
        await page.goto('/graph');
        const canvas = page.getByRole('region', { name: 'Connection map', exact: true });
        const search = page.getByRole('combobox', { name: 'Find a note', exact: true });
        await expect(canvas.locator('canvas').first()).toBeVisible();
        await expect(page.getByRole('region', { name: 'Explore areas', exact: true })).toHaveCount(0);
        await expect(page.getByRole('list', { name: 'Connection areas' })).toHaveCount(0);
        await expect(page.getByRole('list', { name: 'Area notes' })).toHaveCount(0);
        await expect(page.locator('.graph-note-panel')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'All areas', exact: true })).toHaveCount(0);
        await expect(search).toHaveAttribute('placeholder', 'Find a note');
        await expect(search).toHaveCSS('height', '44px');
        await expect(page.getByRole('button', { name: /Explore areas/ })).toHaveCount(0);
        await expect(canvas).toHaveCSS('background-color', scenario.theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(36, 36, 40)');
        let mapBounds = await canvas.boundingBox();
        const cardBounds = await canvas.locator("..").boundingBox();
        const zoomBounds = await page.getByRole('group', { name: 'Graph zoom' }).boundingBox();
        if (!mapBounds || !cardBounds || !zoomBounds) throw new Error('Missing graph layout');
        expect(mapBounds.width).toBeCloseTo(cardBounds.width, 0);
        expect(mapBounds.y).toBeLessThan(240);
        expect(mapBounds.y + mapBounds.height).toBeLessThanOrEqual(scenario.height);
        expect(zoomBounds.x + zoomBounds.width).toBeLessThan(mapBounds.x + mapBounds.width);
        expect(zoomBounds.y).toBeGreaterThan(mapBounds.y + mapBounds.height / 2);

        if (scenario.width >= 1000) {
            expect(zoomBounds.height).toBeGreaterThan(zoomBounds.width);
            expect(mapBounds.height).toBeGreaterThanOrEqual(520);
        } else {
            expect(zoomBounds.width).toBeGreaterThan(zoomBounds.height);
            expect(mapBounds.height).toBeCloseTo(scenario.height * 0.6, 0);
            for (const button of await page.getByRole('group', { name: 'Graph zoom' }).getByRole('button').all()) {
                const bounds = await button.boundingBox();
                expect(bounds?.height).toBeGreaterThanOrEqual(40);
                expect(bounds?.width).toBeGreaterThanOrEqual(40);
            }
        }
        await expect(page.getByRole('button', { name: 'Review notes', exact: true })).toBeVisible();
        await search.fill(hubTitle);
        const listbox = page.getByRole('listbox', { name: 'Matching notes' });
        const areaMatches = listbox.getByRole('group', { name: 'Areas', exact: true });
        const noteMatches = listbox.getByRole('group', { name: 'Notes', exact: true });
        await expect(areaMatches.getByRole('option')).toHaveCount(1);
        await expect(noteMatches.getByRole('option')).toHaveCount(1);
        await expect(listbox.getByRole('option').first()).toHaveAccessibleName(`${hubTitle} · 13 notes`);
        await expect(noteMatches.getByRole('option')).toHaveAccessibleName(`${hubTitle} · ${hubTitle} area`);
        await search.press('Enter');
        const allAreas = page.locator('header').getByRole('button', { name: 'All areas', exact: true });
        await expect(allAreas).toBeVisible();
        await expect(canvas.getByRole('button', { name: 'All areas', exact: true })).toHaveCount(0);
        const areaChip = allAreas.locator('..');
        await expect(areaChip).toHaveText(hubTitle);
        await expect(areaChip.locator('[title]')).toHaveCSS('text-overflow', 'ellipsis');
        await expect(page.getByRole('status')).toContainText(`${hubTitle} area highlighted`);
        await expect(page.getByRole('list', { name: 'Area notes' })).toHaveCount(0);
        await expect(page.locator('.graph-note-panel')).toHaveCount(0);
        const chipBounds = await areaChip.boundingBox();
        const searchBounds = await search.boundingBox();
        mapBounds = await canvas.boundingBox();
        if (!chipBounds || !searchBounds || !mapBounds) throw new Error('Missing area header layout');
        expect(chipBounds.y + chipBounds.height).toBeLessThan(mapBounds.y);
        if (scenario.width >= 1000) {
            expect(chipBounds.x).toBeGreaterThanOrEqual(searchBounds.x + searchBounds.width);
            expect(Math.abs(chipBounds.y + chipBounds.height / 2 - searchBounds.y - searchBounds.height / 2)).toBeLessThan(1);
        } else {
            expect(chipBounds.y).toBeGreaterThanOrEqual(searchBounds.y + searchBounds.height);
            expect(chipBounds.x).toBe(searchBounds.x);
            const closeBounds = await allAreas.boundingBox();
            expect(closeBounds?.width).toBeGreaterThanOrEqual(40);
            expect(closeBounds?.height).toBeGreaterThanOrEqual(40);
        }
        await search.press('ArrowDown');
        await search.press('ArrowDown');
        await search.press('Enter');
        await expect(page).toHaveURL((url) => selectedNoteId(url) === hubId);
        const selected = page.getByRole('region', { name: hubTitle, exact: true });
        await expect(selected.getByRole('heading', { name: hubTitle, exact: true })).toBeFocused();
        await expect(selected.getByRole('link', { name: hubTitle, exact: true })).toHaveAttribute('href', `/${hubId}`);
        await expect(selected.getByRole('link', { name: 'Open note', exact: true })).toHaveAttribute('href', `/${hubId}`);
        await expect(selected.getByText(`${hubTitle} area · 12 connections`, { exact: true })).toBeVisible();
        await expect(allAreas).toBeVisible();
        const selectedBounds = await selected.boundingBox();
        if (!selectedBounds) throw new Error('Missing selected note card');
        if (scenario.width >= 1000) {
            expect(selectedBounds.width).toBeCloseTo(280, 0);
            await expectAnchoredCard(canvas, selected);
            await expect.poll(async () => (await selectedNodePosition(canvas)).x / mapBounds!.width).toBeGreaterThan(0.3);
            expect((await selectedNodePosition(canvas)).x / mapBounds.width).toBeLessThan(0.37);
            expect(selectedBounds.height).toBeLessThan(240);
            await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
            await expectAnchoredCard(canvas, selected);
            await page.getByRole('button', { name: 'Fit connection map', exact: true }).click();
            await expectAnchoredCard(canvas, selected);
        } else {
            expect(selectedBounds.y).toBeGreaterThanOrEqual(mapBounds.y + mapBounds.height);
            expect(selectedBounds.width).toBeCloseTo(mapBounds.width, 0);
        }
        const disclosure = selected.getByRole('button', { name: '12 connections', exact: true });
        const connections = selected.getByRole('list', { name: 'Connected notes' });
        await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
        await expect(connections).toBeHidden();
        await disclosure.click();
        await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
        await expect(connections.getByRole('button')).toHaveCount(6);
        await selected.getByRole('button', { name: 'Show all 12' }).click();
        await expect(connections.getByRole('button')).toHaveCount(12);
        if (scenario.width >= 1000) await expectAnchoredCard(canvas, selected);
        await selected.getByRole('button', { name: 'Show less' }).click();
        await expect(connections.getByRole('button')).toHaveCount(6);
        await selected.getByRole('button', { name: 'Show all 12' }).click();
        await connections.getByRole('button', { name: connectedTitle, exact: true }).click();
        await expect(page).toHaveURL((url) => selectedNoteId(url) === connectedId);
        const connectedCard = page.getByRole('region', { name: connectedTitle, exact: true });
        await expect(connectedCard.getByRole('heading', { name: connectedTitle, exact: true })).toBeFocused();
        await expect(connectedCard.getByRole('button', { name: '1 connection', exact: true })).toHaveAttribute('aria-expanded', 'false');
        if (scenario.width >= 1000) {
            await expectAnchoredCard(canvas, connectedCard);
            const pan = async (start: number, end: number, focusCard = false) => {
                await page.mouse.move(mapBounds!.x + mapBounds!.width * start, mapBounds!.y + mapBounds!.height * 0.8);
                await page.mouse.down();
                if (focusCard) await connectedCard.getByRole('link', { name: 'Open note', exact: true }).focus();
                await page.mouse.move(mapBounds!.x + mapBounds!.width * end, mapBounds!.y + mapBounds!.height * 0.8, { steps: 12 });
                await page.mouse.up();
            };
            await pan(0.1, 0.5);
            await expectAnchoredCard(canvas, connectedCard);
            const shifted = await connectedCard.boundingBox();
            expect(shifted!.x + shifted!.width).toBeLessThan(mapBounds.x + (await selectedNodePosition(canvas)).x);
            await pan(0.9, 0.05, true);
            const panel = page.locator('.graph-note-panel-anchored');
            await expect(panel).toHaveCSS('opacity', '0');
            await expect(panel).toHaveCSS('pointer-events', 'none');
            await expect(panel).toHaveCSS('visibility', 'hidden');
            await expect(panel).toHaveAttribute('inert', '');
            await expect(panel).toHaveAttribute('aria-hidden', 'true');
            await expect(connectedCard).toHaveCount(0);
            await expect(search).toBeFocused();
            await pan(0.05, 0.9);
            await expectAnchoredCard(canvas, connectedCard);
            await expect(panel).not.toHaveAttribute('inert');
            await expect(panel).not.toHaveAttribute('aria-hidden');
            await expect(connectedCard.getByRole('link', { name: 'Open note', exact: true })).toBeVisible();
        }
        await connectedCard.getByRole('button', { name: 'Deselect node', exact: true }).click();
        await expect(search).toBeFocused();
        await expect(allAreas).toBeVisible();
        await search.press('Escape');
        await allAreas.click();
        await expect(allAreas).toHaveCount(0);
        await expect(canvas).toBeFocused();
        await expect(page).toHaveURL((url) => !url.searchParams.has('selected'));
        await search.fill(hubTitle);
        await search.press('ArrowDown');
        await search.press('ArrowDown');
        await search.press('Enter');
        await expect(page).toHaveURL((url) => selectedNoteId(url) === hubId);
        await page.reload();
        await expect(selected).toBeVisible();
        await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
        await selected.getByRole('button', { name: 'Deselect node', exact: true }).click();
        await search.press('Escape');
        await expect(page.locator('.graph-note-panel')).toHaveCount(0);
        await expect(page).toHaveURL((url) => !url.searchParams.has('selected'));
        await page.getByRole('button', { name: 'Fit connection map', exact: true }).click();
        await page.getByRole('heading', { name: 'Knowledge Graph' }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: testInfo.outputPath('graph.png') });
        expect(errors).toEqual([]);
    });
}
