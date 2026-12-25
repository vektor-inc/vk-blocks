import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const targets = [
	'outer',
	'card',
	'animation',
	'fixed-display',
	'gridcolcard',
	'post-list-slider',
	'button',
	'slider',
	'slider-item',
];

// ネストと同期パターン内を含め、実際にエディタが描画した対象を待つ。
async function readTargets(page, name) {
	return page.evaluate((blockName) => {
		const store = window.wp.data.select('core/block-editor');
		return store
			.getClientIdsWithDescendants()
			.map((id) => store.getBlock(id))
			.filter((block) => block?.name === blockName);
	}, name);
}

async function waitForMount(page, editor, name, count = 1) {
	// 高負荷時は共有エンティティの取得だけでも 5 秒を超えるため、描画を最大 30 秒待つ。
	const timeout = 30_000;
	await expect
		.poll(async () => (await readTargets(page, name)).length, { timeout })
		.toBe(count);
	for (const block of await readTargets(page, name)) {
		await expect(
			editor.canvas.locator(`[data-block="${block.clientId}"]`)
		).toBeAttached({ timeout });
	}
	// 保存 ID は effect より前にも存在するため、描画後に React の passive effect まで待つ。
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
	await expect
		.poll(
			async () =>
				(await readTargets(page, name)).every(
					(block) => !!block.attributes.blockId
				),
			{ timeout }
		)
		.toBe(true);
}

async function insertTarget(editor, name, attributes = {}) {
	await editor.insertBlock(
		name === 'vk-blocks/slider-item'
			? { name: 'vk-blocks/slider', innerBlocks: [{ name, attributes }] }
			: { name, attributes }
	);
}

async function saveAndReload(page, admin) {
	await page.evaluate(async () => {
		await window.wp.data.dispatch('core/editor').savePost();
	});
	await page.waitForFunction(
		() => !window.wp.data.select('core/editor').isSavingPost()
	);

	// savePost() は保存に失敗しても例外を投げずに解決する。確かめずに再読み込みすると
	// 直前に保存できた内容が開かれて以降の検証が通ることがあるため、ここで失敗させる。
	const { saved, postId } = await page.evaluate(() => {
		const { select } = window.wp.data;
		return {
			saved: select('core/editor').didPostSaveRequestSucceed(),
			postId: select('core/editor').getCurrentPostId(),
		};
	});
	expect(
		saved,
		`投稿 ${postId} の保存リクエストが失敗したため、再読み込みに進めません`
	).toBe(true);
	await admin.editPost(postId);
}

test.describe('issue #2556 / #3422: blockId の保存・複製・共有', () => {
	for (const label of targets) {
		const name = `vk-blocks/${label}`;
		const reloadBehavior =
			{
				card: 'SCRIPT_DEBUG=true では master と同じく ID を再採番して dirty 化する',
				gridcolcard: 'master と同じく ID を維持して dirty 化する',
			}[label] ?? 'ID を維持して dirty 化しない';
		test(`${label} を配置→保存→リロードすると ${reloadBehavior}`, async ({
			admin,
			editor,
			page,
		}) => {
			await admin.createNewPost();
			await insertTarget(editor, name);
			await waitForMount(page, editor, name);
			const [original] = await readTargets(page, name);
			await saveAndReload(page, admin);
			await waitForMount(page, editor, name);
			const [reloaded] = await readTargets(page, name);
			// SCRIPT_DEBUG=true の StrictMode では effect が再実行される。
			// Card は初回の effect で親 ID を子へ渡し、再実行時に子との衝突で再採番する。
			expect(reloaded.attributes.blockId).toBe(
				label === 'card'
					? reloaded.clientId
					: original.attributes.blockId
			);
			if (label === 'card') {
				expect(reloaded.attributes.blockId).not.toBe(
					original.attributes.blockId
				);
			}
			expect(
				await page.evaluate(() =>
					window.wp.data.select('core/editor').isEditedPostDirty()
				)
			).toBe(['card', 'gridcolcard'].includes(label));
			// GridColCard は子の未保存属性の補完で dirty 化するが、保存 HTML は変わらない。
			if (label === 'gridcolcard') {
				const content = await page.evaluate(() => {
					const store = window.wp.data.select('core/editor');
					return {
						saved: store.getCurrentPost().content,
						edited: store.getEditedPostContent(),
					};
				});
				expect(content.edited).toBe(content.saved);
			}
		});

		test(`${label} を複製すると複製先だけ blockId が変わる`, async ({
			admin,
			editor,
			page,
		}) => {
			await admin.createNewPost();
			await insertTarget(editor, name);
			await waitForMount(page, editor, name);
			const [original] = await readTargets(page, name);
			await page.evaluate(
				(id) =>
					window.wp.data
						.dispatch('core/block-editor')
						.duplicateBlocks([id]),
				original.clientId
			);
			await waitForMount(page, editor, name, 2);
			await expect
				.poll(
					async () =>
						(await readTargets(page, name)).find(
							(block) => block.clientId !== original.clientId
						)?.attributes.blockId
				)
				.not.toBe(original.attributes.blockId);
			const blocks = await readTargets(page, name);
			const duplicate = blocks.find(
				(block) => block.clientId !== original.clientId
			);
			expect(duplicate.attributes.blockId).toBe(duplicate.clientId);
			expect(
				blocks.find((block) => block.clientId === original.clientId)
					.attributes.blockId
			).toBe(original.attributes.blockId);
		});

		for (const parent of ['core/block', 'core/template-part']) {
			test(`${label} は ${parent} 内で保存済み blockId を維持する`, async ({
				admin,
				editor,
				page,
				requestUtils,
			}) => {
				await admin.createNewPost();
				// 実際の共有エンティティを作り、同じ保存 ID を持つ外側のブロックと衝突させる。
				await insertTarget(editor, name, {
					blockId: `shared-${label}`,
				});
				await waitForMount(page, editor, name);
				// SCRIPT_DEBUG=true の Card は StrictMode の effect 再実行で再採番するため、保存時の実 ID を使う。
				const [inserted] = await readTargets(page, name);
				const savedBlockId = inserted.attributes.blockId;
				expect(savedBlockId).toBe(
					label === 'card' ? inserted.clientId : `shared-${label}`
				);
				const entity = await page.evaluate(
					async ({ blockName, parentName }) => {
						const store =
							window.wp.data.select('core/block-editor');
						const source = store.getBlocks()[0];
						const content = window.wp.blocks.serialize([source]);
						const theme = (
							await window.wp.data
								.resolveSelect('core')
								.getCurrentTheme()
						).stylesheet;
						return window.wp.apiFetch({
							path:
								parentName === 'core/block'
									? '/wp/v2/blocks'
									: '/wp/v2/template-parts',
							method: 'POST',
							data: {
								title: `blockId ${blockName}`,
								content,
								status: 'publish',
								...(parentName === 'core/template-part'
									? { slug: `blockid-${Date.now()}`, theme }
									: {}),
							},
						});
					},
					{ blockName: name, parentName: parent }
				);
				let templateId;
				try {
					if (parent === 'core/template-part') {
						// 投稿本文には挿入できないため、共有パーツを参照する実テンプレートを開く。
						templateId = await page.evaluate(async (part) => {
							const source = window.wp.data
								.select('core/block-editor')
								.getBlocks()[0];
							const reference = window.wp.blocks.createBlock(
								'core/template-part',
								{
									slug: part.slug,
									theme: part.theme,
								}
							);
							const template = await window.wp.apiFetch({
								path: '/wp/v2/templates',
								method: 'POST',
								data: {
									slug: `blockid-${Date.now()}`,
									title: 'blockId regression',
									status: 'publish',
									content: window.wp.blocks.serialize([
										source,
										reference,
									]),
								},
							});
							return template.id;
						}, entity);
						await admin.visitSiteEditor({
							postId: templateId,
							postType: 'wp_template',
							canvas: 'edit',
						});
					} else {
						await editor.insertBlock({
							name: parent,
							attributes: { ref: entity.id },
						});
					}
					await waitForMount(page, editor, name, 2);
					const blocks = await readTargets(page, name);
					const nested = await page.evaluate((blockName) => {
						const store =
							window.wp.data.select('core/block-editor');
						return store
							.getClientIdsWithDescendants()
							.filter(
								(id) =>
									store.getBlockName(id) === blockName &&
									store.getBlockParentsByBlockName(id, [
										'core/block',
										'core/template-part',
									]).length > 0
							);
					}, name);
					expect(nested).toHaveLength(1);
					const nestedBlock = blocks.find(
						(block) => block.clientId === nested[0]
					);
					expect(nestedBlock.attributes.blockId).toBe(savedBlockId);
					// Card 以外は外側も保存 ID を維持し、共有エンティティ内との衝突を確認する。
					if (label !== 'card') {
						const outsideBlock = blocks.find(
							(block) => block.clientId !== nested[0]
						);
						expect(outsideBlock.attributes.blockId).toBe(
							savedBlockId
						);
					}
				} finally {
					// 画面の状態に依存せず全件削除し、片方の失敗で残りの片付けを止めない。
					const paths = [
						...(templateId
							? [`/wp/v2/templates/${templateId}`]
							: []),
						`/wp/v2/${parent === 'core/block' ? 'blocks' : 'template-parts'}/${entity.id}`,
					];
					const results = await Promise.allSettled(
						paths.map((path) =>
							requestUtils.rest({
								path,
								method: 'DELETE',
								params: { force: true },
							})
						)
					);
					// soft にして、検証本体の失敗と削除の失敗を両方報告する。
					results.forEach((result, index) => {
						expect
							.soft(
								result.status,
								`削除: ${paths[index]}${result.status === 'rejected' ? `: ${JSON.stringify(result.reason)}` : ''}`
							)
							.toBe('fulfilled');
					});
				}
			});
		}
	}

	for (const label of ['slider', 'post-list-slider']) {
		const name = `vk-blocks/${label}`;
		test(`${label} の実スライド数表示は新規挿入時だけオンになる`, async ({
			admin,
			editor,
			page,
		}) => {
			await admin.createNewPost();
			await insertTarget(editor, name);
			await waitForMount(page, editor, name);
			const [original] = await readTargets(page, name);
			expect(original.attributes.showActualSlideCount).toBe(true);
			await page.evaluate(async (id) => {
				const actions = window.wp.data.dispatch('core/block-editor');
				await actions.updateBlockAttributes(id, {
					showActualSlideCount: false,
				});
				await actions.duplicateBlocks([id]);
			}, original.clientId);
			await waitForMount(page, editor, name, 2);
			expect(
				(await readTargets(page, name)).map(
					(block) => block.attributes.showActualSlideCount
				)
			).toEqual([false, false]);
			await saveAndReload(page, admin);
			await waitForMount(page, editor, name, 2);
			expect(
				(await readTargets(page, name)).map(
					(block) => block.attributes.showActualSlideCount
				)
			).toEqual([false, false]);
			// ID の無い古い保存データを再現し、再読込による初期採番ではオンにしない。
			await page.evaluate(async (blockName) => {
				const store = window.wp.data.select('core/block-editor');
				for (const block of store
					.getBlocks()
					.filter((item) => item.name === blockName)) {
					await window.wp.data
						.dispatch('core/block-editor')
						.updateBlockAttributes(block.clientId, {
							blockId: undefined,
						});
				}
			}, name);
			await saveAndReload(page, admin);
			await waitForMount(page, editor, name, 2);
			expect(
				(await readTargets(page, name)).map(
					(block) => block.attributes.showActualSlideCount
				)
			).toEqual([false, false]);
		});
	}
});
