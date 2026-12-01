import { test, expect } from '@wordpress/e2e-test-utils-playwright';

let originalLoadSeparate: boolean | undefined;

test.afterEach(async ({ admin, page }) => {
	if (originalLoadSeparate === undefined) {
		return;
	}
	await admin.visitAdminPage('options-general.php', 'page=vk_blocks_options');
	const loadSeparate = page.locator(
		'input[name="vk_blocks_options[load_separate_option]"]'
	);
	if ((await loadSeparate.isChecked()) !== originalLoadSeparate) {
		if (originalLoadSeparate) {
			await loadSeparate.check();
		} else {
			await loadSeparate.uncheck();
		}
		const saveButton = page.getByRole('button', { name: 'Save setting' });
		await expect(saveButton).toBeEnabled();
		await Promise.all([
			page.waitForResponse(
				(response) =>
					decodeURIComponent(response.url()).includes(
						'vk-blocks/v1/update_vk_blocks_options'
					) && response.ok()
			),
			saveButton.click(),
		]);
	}
	originalLoadSeparate = undefined;
});

// @title 文字の上下を詰める設定の段落と見出し
test('段落の行間とブロック間隔を維持し、見出し装飾を変えない', async ({
	admin,
	editor,
	page,
}) => {
	// @step 上下を詰めた1行・2行の段落と見出しを投稿に追加する
	// Keep this test on combined CSS even if the following test changes separate loading.
	// 直後の既存テストが分割読み込み設定を変更しても、このテストは結合 CSS で再現する。
	await admin.visitAdminPage('options-general.php', 'page=vk_blocks_options');
	const loadSeparate = page.locator(
		'input[name="vk_blocks_options[load_separate_option]"]'
	);
	originalLoadSeparate = await loadSeparate.isChecked();
	if (originalLoadSeparate) {
		await loadSeparate.uncheck();
		await Promise.all([
			page.waitForResponse(
				(response) =>
					decodeURIComponent(response.url()).includes(
						'vk-blocks/v1/update_vk_blocks_options'
					) && response.ok()
			),
			page.getByRole('button', { name: 'Save setting' }).click(),
		]);
	}
	await admin.createNewPost();
	await editor.insertBlock({
		name: 'core/paragraph',
		attributes: { content: 'Before trim' },
	});
	await editor.insertBlock({
		name: 'core/paragraph',
		attributes: {
			className: 'is-vk-trim-both',
			content: 'One line',
			style: { typography: { fontSize: '20px', lineHeight: '32px' } },
		},
	});
	await editor.insertBlock({
		name: 'core/paragraph',
		attributes: {
			className: 'is-vk-trim-both',
			content: 'First line<br>Second line',
			style: { typography: { fontSize: '20px', lineHeight: '32px' } },
		},
	});
	await editor.insertBlock({
		name: 'core/paragraph',
		attributes: {
			content:
				'Drop cap paragraph with enough text to wrap around the initial letter.',
			dropCap: true,
			className: 'is-vk-trim-both',
		},
	});
	await editor.insertBlock({
		name: 'core/heading',
		attributes: { content: 'Plain heading', level: 2 },
	});
	await editor.insertBlock({
		name: 'core/heading',
		attributes: {
			content: 'Trimmed heading',
			level: 2,
			className: 'is-vk-trim-both',
		},
	});

	// Confirm the elements remain paragraphs in the editor.
	// エディター内も p 要素であることを確認する。
	await expect(editor.canvas.locator('p.is-vk-trim-both')).toHaveCount(3);
	const postId = await editor.publishPost();
	await page.goto(`/?p=${postId}`);

	// @check 1行は文字サイズ、2行は文字サイズと1行分の行間に近い高さになる
	const paragraphs = page.locator('p.is-vk-trim-both');
	await expect(paragraphs).toHaveCount(3);
	const metrics = await paragraphs.evaluateAll((elements) =>
		elements.map((element) => {
			const style = getComputedStyle(element);
			const rect = element.getBoundingClientRect();
			return {
				top: rect.top,
				bottom: rect.bottom,
				height: rect.height,
				fontSize: parseFloat(style.fontSize),
				lineHeight: parseFloat(style.lineHeight),
				marginBottom: parseFloat(style.marginBottom),
			};
		})
	);
	expect(Math.abs(metrics[0].height - metrics[0].fontSize)).toBeLessThan(2);
	expect(
		Math.abs(
			metrics[1].height - (metrics[1].fontSize + metrics[1].lineHeight)
		)
	).toBeLessThan(2);

	// @check 前の段落との間隔と後のドロップキャップ段落との間隔が保たれる
	const before = await page
		.locator('p', { hasText: 'Before trim' })
		.evaluate((element) => ({
			bottom: element.getBoundingClientRect().bottom,
			marginBottom: parseFloat(getComputedStyle(element).marginBottom),
		}));
	expect(metrics[0].top - before.bottom).toBeGreaterThanOrEqual(
		before.marginBottom - 1
	);
	expect(metrics[2].top - metrics[1].bottom).toBeGreaterThanOrEqual(
		metrics[1].marginBottom - 1
	);
	// @check ドロップキャップの回り込みが維持され、次の見出しと重ならない
	const dropCap = page.locator('p.has-drop-cap.is-vk-trim-both');
	await expect(dropCap).toHaveCount(1);
	const dropCapLetterRatio = await dropCap.evaluate((element) => {
		const firstText = Array.from(element.childNodes).find(
			(node) =>
				node.nodeType === Node.TEXT_NODE && node.textContent?.length
		);
		if (!firstText) {
			return 0;
		}
		const range = document.createRange();
		range.setStart(firstText, 0);
		range.setEnd(firstText, 1);
		return (
			range.getBoundingClientRect().height /
			parseFloat(getComputedStyle(element).fontSize)
		);
	});
	expect(dropCapLetterRatio).toBeGreaterThan(3);
	const dropCapBottom = await dropCap.evaluate(
		(element) => element.getBoundingClientRect().bottom
	);
	const firstHeadingTop = await page
		.locator('h2.wp-block-heading')
		.first()
		.evaluate((element) => element.getBoundingClientRect().top);
	expect(firstHeadingTop).toBeGreaterThanOrEqual(dropCapBottom);

	// @check 見出しの装飾用疑似要素は設定の有無で変わらない
	const headingContent = await page
		.locator('h2.wp-block-heading')
		.evaluateAll((elements) =>
			elements.map((element) => ({
				before: getComputedStyle(element, '::before').content,
				after: getComputedStyle(element, '::after').content,
			}))
		);
	expect(headingContent[1]).toEqual(headingContent[0]);
});
