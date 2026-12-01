import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { collectRuntimeErrors } from './helpers/runtime-errors';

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
    return { hubId, hubTitle: titles[0] };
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
        const { hubId, hubTitle } = await seedGraph(page);
        await page.goto('/graph');
        const canvas = page.getByRole('region', { name: 'Connection map', exact: true });
        const startingPoint = page.getByRole('region', { name: `Start with ${hubTitle}`, exact: true });
        const areas = page.getByRole('button', { name: 'Explore areas 6', exact: true });
        await expect(canvas.locator('canvas').first()).toBeVisible();
        await expect(startingPoint).toBeVisible();
        await expect(areas).toHaveText(/^Areas\s*6$/);
        await expect(areas).toHaveCSS('height', '44px');
        await expect(canvas).toHaveCSS('background-color', scenario.theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(27, 48, 63)');
        const mapBounds = await canvas.boundingBox();
        const panelBounds = await startingPoint.boundingBox();
        const zoomBounds = await page.getByRole('group', { name: 'Graph zoom' }).boundingBox();
        if (!mapBounds || !panelBounds || !zoomBounds) throw new Error('Missing graph layout');
        expect(mapBounds.y).toBeLessThan(240);
        expect(mapBounds.y + mapBounds.height).toBeLessThanOrEqual(scenario.height);
        expect(zoomBounds.x + zoomBounds.width).toBeLessThan(mapBounds.x + mapBounds.width);
        expect(zoomBounds.y).toBeGreaterThan(mapBounds.y + mapBounds.height / 2);
        expect(zoomBounds.height).toBeGreaterThan(zoomBounds.width);
        if (scenario.width >= 1000) {
            expect(mapBounds.height).toBeGreaterThanOrEqual(520);
            expect(panelBounds.width).toBe(280);
            expect(panelBounds.x).toBe(mapBounds.x + 16);
            expect(panelBounds.y).toBe(mapBounds.y + 16);
        } else {
            expect(panelBounds.y).toBeGreaterThanOrEqual(mapBounds.y + mapBounds.height);
            expect(mapBounds.height).toBeCloseTo(scenario.height * 0.6, 0);
            for (const button of await page.getByRole('group', { name: 'Graph zoom' }).getByRole('button').all()) {
                const bounds = await button.boundingBox();
                expect(bounds?.height).toBeGreaterThanOrEqual(40);
                expect(bounds?.width).toBeGreaterThanOrEqual(40);
            }
        }
        const connections = startingPoint.getByRole('list', { name: 'Connected notes' });
        await expect(connections.getByRole('button')).toHaveCount(6);
        await startingPoint.getByRole('button', { name: 'Show all 12' }).click();
        await expect(connections.getByRole('button')).toHaveCount(12);
        await startingPoint.getByRole('button', { name: 'Show less' }).click();
        await startingPoint.getByRole('button', { name: 'Select', exact: true }).click();
        await expect(page).toHaveURL((url) => url.searchParams.get('selected') === hubId);
        const selected = page.getByRole('region', { name: hubTitle, exact: true });
        await expect(selected.getByRole('link', { name: hubTitle, exact: true })).toHaveAttribute('href', `/${hubId}`);
        await page.reload();
        await expect(selected).toBeVisible();
        await areas.click();
        const areaList = page.getByRole('list', { name: 'Connection areas' });
        await expect(areaList.getByRole('button')).toHaveCount(6);
        const area = areaList.getByRole('button', { name: `${hubTitle} area · 13 notes`, exact: true });
        await area.click();
        await expect(area).toHaveAttribute('aria-pressed', 'true');
        await expect(page).toHaveURL((url) => !url.searchParams.has('selected'));
        await page.keyboard.press('Escape');
        await expect(areas).toBeFocused();
        await page.getByRole('button', { name: 'Fit connection map', exact: true }).click();
        await page.getByRole('heading', { name: 'Knowledge Graph' }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: testInfo.outputPath('graph.png') });
        expect(errors).toEqual([]);
    });
}
