import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import type { RequestUtils } from '@wordpress/e2e-test-utils-playwright';
import type { Page } from '@playwright/test';
import { waitForRenderedEffects } from './utils/effects';
import { registerPostCleanup } from './utils/post-cleanup';

/**
 * issue #3339 の回帰テスト: グリッドカラムカードの「ヘッダー画像欄」「フッターボタン欄」の初期値
 *
 * 【不具合】
 *   WordPress 7.1 のブロックエディタでグリッドカラムカードを新しく置くと、
 *   親（グリッドカラムカード）の headerDisplay / footerDisplay が「削除」(delete) で始まり、
 *   子（グリッドカラムカードアイテム）は「表示」(display) のまま食い違っていた。
 *   7.1 では子の中身（ヘッダー / ボディ / フッター）がテンプレートで後から作られるため、
 *   中身ができる前に親の自動補正が「ヘッダー / フッターが無い」と判定して親だけ delete にしていた。
 *
 * 【このテストで確認すること】
 *   1. 新しく置いた直後、親と子の headerDisplay / footerDisplay が一致し、既定の display である
 *   2. 既存ユーザー: サイドバーで「削除」を選んで保存したカードを開き直しても、親・子とも delete のまま
 *   3. 既存ユーザー: 子の中にヘッダー / フッターのブロックが本当に無い保存済みカードを開くと、
 *      従来どおりヘッダー / フッターが補われ、親・子とも delete になる（自動補正を壊していない）
 *
 * 認証・baseURL は標準 e2e ハーネス（global-setup / playwright.config）に従う。
 * 固定待機（waitForTimeout）は使わず、ストアの状態待機（waitForFunction）で待つ。
 */

const createdPostIds = registerPostCleanup();

/**
 * エディタ上のグリッドカラムカード 1 件ぶんの状態。
 */
type CardState = {
	parent: { headerDisplay: string; footerDisplay: string };
	items: Array<{
		headerDisplay: string;
		footerDisplay: string;
		innerNames: string[];
		headerBlockDisplay: string | undefined;
		footerBlockDisplay: string | undefined;
	}>;
};

/**
 * 最上位のグリッドカラムカードについて、親・子の自動補正と値の受け渡しが終わるまで待ち、状態を返す。
 *
 * 待つ条件:
 * - 子（アイテム）が 1 件以上あり、すべての子の中身がヘッダー / ボディ / フッターの 3 つそろっている
 *   （7.1 ではテンプレートで中身が後から作られるため、そろうまで待つ）
 * - 親と子が描画され、親から子への値の受け渡し（useEffect）が少なくとも 1 回走っている
 *   （値が同じなら何も書き込まれず属性に目印が残らないため、useEffect の実行を待つ）
 * - 子から中のヘッダー / フッターへの値の受け渡しが終わっている
 *
 * @param page Playwright の Page
 * @return 親と各子の headerDisplay / footerDisplay など
 */
async function waitForSettledCard(page: Page): Promise<CardState> {
	// 子がすべて画面に描画されるまで待つ（エディタ本体は iframe の中にある場合がある）
	await page.waitForFunction(() => {
		const card = window.wp?.data
			?.select('core/block-editor')
			?.getBlocks()
			.find((block) => block.name === 'vk-blocks/gridcolcard');
		if (!card || card.innerBlocks.length === 0) {
			return false;
		}
		const canvas =
			document.querySelector<HTMLIFrameElement>(
				'iframe[name="editor-canvas"]'
			)?.contentDocument ?? document;
		return card.innerBlocks.every((item) =>
			canvas.querySelector(`[data-block="${item.clientId}"]`)
		);
	});
	await waitForRenderedEffects(page);

	// 中身がそろい、中のヘッダー / フッターまで値が行き渡るまで待つ
	await page.waitForFunction(() => {
		const card = window.wp.data
			.select('core/block-editor')
			.getBlocks()
			.find((block) => block.name === 'vk-blocks/gridcolcard');
		if (!card || card.innerBlocks.length === 0) {
			return false;
		}
		return card.innerBlocks.every((item) => {
			const names = item.innerBlocks.map((block) => block.name);
			if (
				names.join(',') !==
				[
					'vk-blocks/gridcolcard-item-header',
					'vk-blocks/gridcolcard-item-body',
					'vk-blocks/gridcolcard-item-footer',
				].join(',')
			) {
				return false;
			}
			const [header, , footer] = item.innerBlocks;
			return (
				header.attributes.headerDisplay ===
					item.attributes.headerDisplay &&
				footer.attributes.footerDisplay ===
					item.attributes.footerDisplay
			);
		});
	});

	return page.evaluate(() => {
		const card = window.wp.data
			.select('core/block-editor')
			.getBlocks()
			.find((block) => block.name === 'vk-blocks/gridcolcard');
		return {
			parent: {
				headerDisplay: card.attributes.headerDisplay,
				footerDisplay: card.attributes.footerDisplay,
			},
			items: card.innerBlocks.map((item) => {
				const header = item.innerBlocks.find(
					(block) =>
						block.name === 'vk-blocks/gridcolcard-item-header'
				);
				const footer = item.innerBlocks.find(
					(block) =>
						block.name === 'vk-blocks/gridcolcard-item-footer'
				);
				return {
					headerDisplay: item.attributes.headerDisplay,
					footerDisplay: item.attributes.footerDisplay,
					innerNames: item.innerBlocks.map((block) => block.name),
					headerBlockDisplay: header?.attributes.headerDisplay,
					footerBlockDisplay: footer?.attributes.footerDisplay,
				};
			}),
		};
	});
}

/**
 * 保存済みのグリッドカラムカードを含む下書きを作り、その投稿 ID を返す。
 *
 * ブロックのマークアップは手で組み立てず、エディタに登録済みのブロックの save() で
 * 書き出す（createBlock → serialize）。手書きだとブロック検証で無効扱いになりうるため。
 *
 * @param page         エディタを開いている Page（ブロックの登録が終わっている必要がある）
 * @param requestUtils RequestUtils フィクスチャ
 * @param variant      'deleted' = サイドバーで「削除」を選んだ状態 / 'missing' = 子にヘッダー・フッターのブロックが無い状態
 * @return 作成した投稿 ID
 */
async function createSavedCardPost(
	page: Page,
	requestUtils: RequestUtils,
	variant: 'deleted' | 'missing'
): Promise<number> {
	// エディタのブロック定義で保存用のマークアップを作る
	const content = await page.evaluate((kind) => {
		const { createBlock, serialize } = window.wp.blocks;
		const body = () =>
			createBlock('vk-blocks/gridcolcard-item-body', {}, [
				createBlock('core/paragraph', { content: 'Card body' }),
			]);
		const item = () =>
			kind === 'deleted'
				? createBlock(
						'vk-blocks/gridcolcard-item',
						{ headerDisplay: 'delete', footerDisplay: 'delete' },
						[
							createBlock('vk-blocks/gridcolcard-item-header', {
								headerDisplay: 'delete',
							}),
							body(),
							createBlock('vk-blocks/gridcolcard-item-footer', {
								footerDisplay: 'delete',
							}),
						]
					)
				: // ロックを外してヘッダー / フッターを消した古い保存内容（issue #2778）を想定し、ボディだけにする
					createBlock('vk-blocks/gridcolcard-item', {}, [body()]);
		const card = createBlock(
			'vk-blocks/gridcolcard',
			kind === 'deleted'
				? {
						blockId: 'e2e-3339-deleted',
						headerDisplay: 'delete',
						footerDisplay: 'delete',
					}
				: { blockId: 'e2e-3339-missing' },
			[item(), item()]
		);
		return serialize([card]);
	}, variant);

	// requestUtils.createPost() は型定義が date_gmt を必須にしている（上流の型不備）ため、rest() で直接作成する
	const post = await requestUtils.rest({
		path: '/wp/v2/posts',
		method: 'POST',
		data: {
			title: `Grid column card ${variant}`,
			content,
			status: 'draft',
		},
	});
	createdPostIds.push(post.id);
	return post.id;
}

test.describe('issue #3339: グリッドカラムカードのヘッダー画像欄・フッターボタン欄の初期値', () => {
	test('新しく置いた直後、親と子のヘッダー画像欄・フッターボタン欄がどちらも「表示」でそろう', async ({
		admin,
		editor,
		page,
	}) => {
		// 新規投稿にグリッドカラムカードを置く
		await admin.createNewPost();
		await editor.insertBlock({ name: 'vk-blocks/gridcolcard' });

		// 子の中身がそろい、親子の値の受け渡しが終わるまで待つ
		const state = await waitForSettledCard(page);

		// 親は block.json の既定値どおり「表示」で始まる
		expect(
			state.parent,
			'#3339: 新しく置いた親のヘッダー画像欄・フッターボタン欄は「表示」'
		).toEqual({ headerDisplay: 'display', footerDisplay: 'display' });

		// 子も「表示」で、親と食い違わない
		expect(state.items.length).toBe(2);
		for (const item of state.items) {
			expect(item.headerDisplay).toBe(state.parent.headerDisplay);
			expect(item.footerDisplay).toBe(state.parent.footerDisplay);
		}
	});

	test('既存ユーザー: サイドバーで「削除」を選んで保存したカードを開き直しても、親・子とも「削除」のまま', async ({
		admin,
		page,
		requestUtils,
	}) => {
		// ブロック定義を読み込むためにエディタを開き、「削除」を選んだ状態のカードを下書きとして保存する
		await admin.createNewPost();
		const postId = await createSavedCardPost(page, requestUtils, 'deleted');

		// 保存した下書きを開き直す
		await admin.editPost(postId);
		const state = await waitForSettledCard(page);

		// 親・子・中のヘッダー / フッターとも「削除」のまま
		expect(state.parent).toEqual({
			headerDisplay: 'delete',
			footerDisplay: 'delete',
		});
		for (const item of state.items) {
			expect(item.headerDisplay).toBe('delete');
			expect(item.footerDisplay).toBe('delete');
			expect(item.headerBlockDisplay).toBe('delete');
			expect(item.footerBlockDisplay).toBe('delete');
		}
	});

	test('既存ユーザー: 子にヘッダー・フッターのブロックが無いカードを開くと、補われたうえで親・子とも「削除」になる', async ({
		admin,
		page,
		requestUtils,
	}) => {
		// ブロック定義を読み込むためにエディタを開き、子がボディだけのカードを下書きとして保存する
		await admin.createNewPost();
		const postId = await createSavedCardPost(page, requestUtils, 'missing');

		// 保存した下書きを開き直す
		await admin.editPost(postId);
		const state = await waitForSettledCard(page);

		// 欠けていたヘッダー / フッターが補われ、親も子も「削除」にそろう（PR #2780 の自動補正）
		expect(state.parent).toEqual({
			headerDisplay: 'delete',
			footerDisplay: 'delete',
		});
		for (const item of state.items) {
			expect(item.innerNames).toEqual([
				'vk-blocks/gridcolcard-item-header',
				'vk-blocks/gridcolcard-item-body',
				'vk-blocks/gridcolcard-item-footer',
			]);
			expect(item.headerDisplay).toBe('delete');
			expect(item.footerDisplay).toBe('delete');
			expect(item.headerBlockDisplay).toBe('delete');
			expect(item.footerBlockDisplay).toBe('delete');
		}
	});
});
