/**
 * Issue #3423: In the accordion FAQ, the accessible name of a question is not "Question".
 * よくある質問ブロックのアコーディオンで、質問の読み上げ名が「質問」にならないこと。
 *
 * The name, hit area, focus ring and scrolling can only be checked in a real browser.
 * 読み上げ名の算出・行の端や矢印の当たり・枠線・スクロールは実画面でしか確かめられない。
 */
import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import { registerPostCleanup } from './utils/post-cleanup';

// Post IDs to delete after the spec / クリーンアップ用に作成した投稿 ID を保持（スペック終了時にまとめて削除される）
const createdPostIds = registerPostCleanup();

// Closed accordion FAQ including the saved aria-label / アコーディオン（閉じた状態）のよくある質問。保存済みの aria-label を含む
const CONTENT = `<!-- wp:vk-blocks/faq2 {"showContent":"close"} -->
<div class="wp-block-vk-blocks-faq2 vk_faq  [accordion_trigger_switch]"><div class="vk_faq-header"></div><dl class="vk_faq-body"><!-- wp:vk-blocks/faq2-q -->
<dt class="wp-block-vk-blocks-faq2-q vk_faq_title" aria-label="Question"><!-- wp:paragraph -->
<p>Can I cancel my order?</p>
<!-- /wp:paragraph --></dt>
<!-- /wp:vk-blocks/faq2-q -->

<!-- wp:vk-blocks/faq2-a -->
<dd class="wp-block-vk-blocks-faq2-a vk_faq_content" aria-label="Answer"><!-- wp:paragraph -->
<p>Yes, you can.</p>
<!-- /wp:paragraph --></dd>
<!-- /wp:vk-blocks/faq2-a --></dl><div class="vk_faq-footer"></div></div>
<!-- /wp:vk-blocks/faq2 -->
<!-- wp:spacer {"height":"2000px"} -->
<div style="height:2000px" aria-hidden="true" class="wp-block-spacer"></div>
<!-- /wp:spacer -->`;

test.describe('Issue #3423 FAQ accordion question name', () => {
	test.beforeAll(async ({ requestUtils }) => {
		await requestUtils.activateTheme('twentytwentyfive');
	});

	test('質問文がボタン名になり、行のどこを押してもキーでも開閉する', async ({
		requestUtils,
		page,
		browserName,
	}) => {
		const post = await requestUtils.rest({
			path: '/wp/v2/posts',
			method: 'POST',
			data: {
				title: 'FAQ3423 accordion',
				status: 'publish',
				content: CONTENT,
			},
		});
		createdPostIds.push(post.id);
		await page.goto(`/?p=${post.id}`);

		// The accessible name is the question and dt is not a button / 読み上げ名は質問文になり、dt はボタン扱いにならない
		const title = page.locator('dt.vk_faq_title');
		const button = title.getByRole('button', {
			name: 'Can I cancel my order?',
			exact: true,
		});
		await expect(button).toBeVisible();
		await expect(title).not.toHaveAttribute('role', /.*/);
		await expect(title).not.toHaveAttribute('aria-label', /.*/);
		// Check the answer as seen on screen, not only aria-expanded / aria-expanded だけでなく、回答が画面に出ているかも確かめる
		const answer = page.locator('dd.vk_faq_content');
		const expectOpen = async (isOpen: boolean) => {
			await expect(button).toHaveAttribute(
				'aria-expanded',
				String(isOpen)
			);
			await expect(answer).toHaveCSS('opacity', isOpen ? '1' : '0');
			const height = expect.poll(
				async () => (await answer.boundingBox())?.height ?? 0
			);
			if (isOpen) {
				await height.toBeGreaterThan(0);
				await expect(answer.getByText('Yes, you can.')).toBeVisible();
			} else {
				await height.toBe(0);
			}
		};
		await expectOpen(false);

		// Clicking the question text draws no ring, even with the theme's :focus outline / テーマの :focus の枠線があっても、質問文のクリックでは枠を出さない
		await button.getByText('Can I cancel my order?').click();
		await expect(button).toBeFocused();
		await expect(button).toHaveCSS('outline-style', 'none');
		await expectOpen(true);
		await button.getByText('Can I cancel my order?').click();
		await expectOpen(false);

		// Clicking the padding or the arrow toggles once and focuses the button / 左上の余白と、右側の矢印の位置を押しても1回ずつ開閉し、フォーカスはボタンに入る
		await button.evaluate((element) => (element as HTMLElement).blur());
		await title.click({ position: { x: 2, y: 2 } });
		await expectOpen(true);
		await expect(button).toBeFocused();
		const box = await title.boundingBox();
		const arrow = { x: box!.width - 8, y: box!.height / 2 };
		await title.click({ position: arrow });
		await expectOpen(false);

		// After clicking the arrow, no ring is drawn and Space closes the row without scrolling / 矢印を押して開いた直後は枠線を出さず、Space で閉じてもスクロールしない
		await button.evaluate((element) => (element as HTMLElement).blur());
		await title.click({ position: arrow });
		await expectOpen(true);
		await expect(button).toBeFocused();
		await expect(title).toHaveCSS('outline-style', 'none');
		await expect(button).toHaveCSS('outline-style', 'none');
		const scrollAfterClick = await page.evaluate(() => window.scrollY);
		await page.keyboard.press('Space');
		await expectOpen(false);
		expect(await page.evaluate(() => window.scrollY)).toBe(
			scrollAfterClick
		);
		// The key press brings the ring around the whole row. Firefox does not do this after a mouse focus / キーを押すと、行全体に枠線が出る。Firefox はマウスでフォーカスしたあとのキー操作では出さない
		if (browserName !== 'firefox') {
			await expect(title).toHaveCSS('outline-style', 'solid');
			await expect(button).toHaveCSS('outline-style', 'none');
		}

		// Keyboard focus draws the ring around the whole row / キーボードで選ぶと、枠線は質問の行全体に付く
		await button.focus();
		await page.keyboard.press('Shift+Tab');
		await page.keyboard.press('Tab');
		await expect(button).toBeFocused();
		await expect(title).toHaveCSS('outline-style', 'solid');
		await expect(button).toHaveCSS('outline-style', 'none');

		// Enter / Space toggle and Space does not scroll the page / Enter / Space で開閉し、Space でページはスクロールしない
		await page.keyboard.press('Enter');
		await expectOpen(true);
		const scrollY = await page.evaluate(() => window.scrollY);
		await page.keyboard.press('Space');
		await expectOpen(false);
		expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
	});
});
