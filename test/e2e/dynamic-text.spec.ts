import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const POST_PASSWORD = 'e2e-password';

test.describe('Dynamic Text', () => {
	let postId: number;

	test.beforeAll(async ({ requestUtils }) => {
		// カスタムフィールドは、REST API で書き込める WordPress 本体の「footnotes」を使う。
		// （専用のフィールドを登録するプラグインを用意しなくて済むようにするため）
		const post = await requestUtils.rest({
			method: 'POST',
			path: '/wp/v2/posts',
			data: {
				title: 'Dynamic Text password notice',
				status: 'publish',
				password: POST_PASSWORD,
				content: ['div', 'p']
					.map(
						(tagName) =>
							`<!-- wp:vk-blocks/dynamic-text ${JSON.stringify({
								displayElement: 'custom-field',
								customFieldName: 'footnotes',
								tagName,
							})} /-->\n\n<!-- wp:paragraph -->\n<p>Next block</p>\n<!-- /wp:paragraph -->`
					)
					.join('\n\n'),
				meta: {
					footnotes: JSON.stringify([
						{ id: 'e2e', content: 'value' },
					]),
				},
			},
		});
		postId = post.id;
	});

	test.afterAll(async ({ requestUtils }) => {
		// 作成に失敗したときは消すものが無い
		if (postId) {
			await requestUtils.rest({
				method: 'DELETE',
				path: `/wp/v2/posts/${postId}`,
				params: { force: true },
			});
		}
	});

	// #3431: 値と案内が離れて見え、案内が次のブロックのものに見えていた
	test('パスワード入力後の案内が、次のブロックより値の近くに表示される', async ({
		admin,
		editor,
		page,
	}) => {
		// 公開ページのパスワード欄から入力し、値が表示される状態にする
		await page.goto(`/?p=${postId}`);
		await page.locator('input[name="post_password"]').fill(POST_PASSWORD);
		await page.locator('.post-password-form input[type="submit"]').click();
		await expect(page.locator('.post-password-form')).toHaveCount(0);

		await admin.editPost(postId);

		// 値のタグが div（余白なし）と p（テーマの余白つき）の両方で確かめる
		for (const [index, tagName] of ['div', 'p'].entries()) {
			const block = editor.canvas
				.locator('[data-type="vk-blocks/dynamic-text"]')
				.nth(index);
			const value = block.locator(`${tagName}.vk_dynamicText`);
			await expect(value).toContainText('value');

			const valueBox = await value.boundingBox();
			const noticeBox = await block
				.locator('.vk_dynamicText_passwordNotice')
				.boundingBox();
			const nextBox = await editor.canvas
				.locator('[data-type="core/paragraph"]')
				.nth(index)
				.boundingBox();

			const gapToValue = noticeBox!.y - (valueBox!.y + valueBox!.height);
			const gapToNext = nextBox!.y - (noticeBox!.y + noticeBox!.height);
			expect(gapToValue, tagName).toBeGreaterThan(0);
			expect(gapToValue, tagName).toBeLessThan(gapToNext);
		}
	});
});
