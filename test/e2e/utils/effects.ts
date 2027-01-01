import type { Page } from '@playwright/test';

/**
 * すでに描画されたブロックの useEffect が実行し終わるまで待つ。
 *
 * React は新しい描画を始める前に、残っている useEffect を先に実行する。
 * そのため、別の場所で小さな部品を描画し、その useEffect が動いた時点で、
 * 先に描画されていたブロックの useEffect も終わっている。
 * 対象のブロックが描画されたことは、呼び出す前に確かめておく。
 *
 * @param page Playwright の Page
 */
export async function waitForRenderedEffects(page: Page): Promise<void> {
	await page.evaluate(async () => {
		const { createRoot, createElement, useEffect } = window.wp.element;
		const root = createRoot(document.createElement('div'));
		try {
			await new Promise<void>((resolve) => {
				function EffectBarrier() {
					useEffect(() => resolve(), []);
					return null;
				}
				root.render(createElement(EffectBarrier));
			});
		} finally {
			root.unmount();
		}
	});
}
