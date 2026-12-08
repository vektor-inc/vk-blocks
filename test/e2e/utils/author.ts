import type { Page } from '@playwright/test';
import { expect } from '@wordpress/e2e-test-utils-playwright';
import type { RequestUtils } from '@wordpress/e2e-test-utils-playwright';

// 投稿者（編集権限の少ない利用者）でブロックを確かめるテスト用の、投稿者の作成・ログイン・後片付け。
// Helpers to create, log in as and clean up an author for tests that check blocks with limited capabilities.

const AUTHOR_PASSWORD = 'password';

export type Author = {
	id: number;
	username: string;
};

type CleanUpTargets = {
	postIds?: Array<number | undefined>;
	pageIds?: Array<number | undefined>;
	categoryIds?: Array<number | undefined>;
};

/**
 * テストごとに一意の投稿者を作る。
 * Create a unique author for each test.
 *
 * @param requestUtils REST を呼ぶ管理者のユーティリティ / Admin request utils.
 * @param suffix       ユーザー名を一意にする文字列 / String that makes the username unique.
 * @return 作った投稿者の ID とユーザー名 / ID and username of the created author.
 */
export const createAuthor = async (
	requestUtils: RequestUtils,
	suffix: string
): Promise<Author> => {
	const username = `author${suffix}`;
	const author = await requestUtils.createUser({
		username,
		email: `${username}@example.com`,
		password: AUTHOR_PASSWORD,
		roles: ['author'],
	});
	// 作ったばかりのユーザーはエディタの設定が未保存のため、エディタを開くと
	// 「Welcome to the editor」のウェルカムガイド（モーダル）が少し遅れて出る。
	// モーダルが出ている間は背後の画面が操作対象から外れ、サイドバーのボタンなどが
	// 見つからなくなる（結果がタイミングで揺れる）。admin.createNewPost() の既定の
	// 非表示処理は、ユーザー設定の読み込みと競合して間に合わないことがあるため、
	// 投稿者を作った時点でウェルカムガイドを出さない設定を保存しておく。
	// A freshly created user has no saved editor preferences, so the "Welcome to the
	// editor" guide modal opens shortly after the editor loads and hides the rest of the page
	// from role queries. admin.createNewPost() hides it too, but loses the race against the
	// user preferences loading, so save "no welcome guide" when the author is created.
	await requestUtils.rest({
		path: `/wp/v2/users/${author.id}`,
		method: 'POST',
		data: {
			meta: {
				persisted_preferences: {
					'core/edit-post': { welcomeGuide: false },
					'core/edit-site': { welcomeGuide: false },
					_modified: new Date().toISOString(),
				},
			},
		},
	});
	return { id: author.id, username };
};

/**
 * ブラウザのログインを、作った投稿者に切り替える。
 * Switch the browser login to the created author.
 *
 * @param page     ブラウザのページ / Browser page.
 * @param username 投稿者のユーザー名 / Username of the author.
 */
export const loginAs = async (page: Page, username: string) => {
	await page.context().clearCookies();
	await page.goto('/wp-login.php');
	// ログイン画面の自動フォーカスで入力先がずれないよう、入力値を確かめてから送信する。
	// Confirm the field values before submitting, as the login page autofocus can shift the input target.
	const userLogin = page.locator('#user_login');
	const userPass = page.locator('#user_pass');
	await expect(async () => {
		await userLogin.fill(username);
		await userPass.fill(AUTHOR_PASSWORD);
		await expect(userLogin).toHaveValue(username, { timeout: 500 });
		await expect(userPass).toHaveValue(AUTHOR_PASSWORD, {
			timeout: 500,
		});
	}).toPass();
	await page.getByRole('button', { name: 'Log In' }).click();
	await page.locator('#wpadminbar').waitFor({ state: 'visible' });
};

/**
 * 後片付け: 先にページを閉じ、作った投稿・固定ページ・カテゴリーと投稿者を削除する。
 * Cleanup: close the page first, then delete the created posts, pages, categories and author.
 *
 * ページを先に閉じるのは、削除後の投稿者による設定保存（POST /wp/v2/users/me の 500）を防ぐため。
 * 子ページは親より前に渡す。投稿者が作った自動下書きなどは管理者へ移す。
 * The page is closed first to prevent the deleted author's preference save (500 on POST /wp/v2/users/me).
 * Pass child pages before their parents. Posts left by the author (such as auto-drafts) are reassigned to the admin.
 *
 * @param page                ブラウザのページ / Browser page.
 * @param requestUtils        REST を呼ぶ管理者のユーティリティ / Admin request utils.
 * @param author              作った投稿者（無ければ undefined）/ Created author, or undefined.
 * @param targets             削除する投稿・固定ページ・カテゴリーの ID / IDs of posts, pages and categories to delete.
 * @param targets.postIds     削除する投稿の ID / IDs of posts to delete.
 * @param targets.pageIds     削除する固定ページの ID（子ページを先に）/ IDs of pages to delete (children first).
 * @param targets.categoryIds 削除するカテゴリーの ID / IDs of categories to delete.
 */
export const cleanUp = async (
	page: Page,
	requestUtils: RequestUtils,
	author: Author | undefined,
	{ postIds = [], pageIds = [], categoryIds = [] }: CleanUpTargets = {}
) => {
	await page.close();
	const paths = [
		...postIds.filter(Boolean).map((id) => `/wp/v2/posts/${id}`),
		...pageIds.filter(Boolean).map((id) => `/wp/v2/pages/${id}`),
		...categoryIds.filter(Boolean).map((id) => `/wp/v2/categories/${id}`),
	];
	for (const path of paths) {
		await requestUtils.rest({
			path,
			method: 'DELETE',
			params: { force: true },
		});
	}
	if (author) {
		const admin = await requestUtils.rest({ path: '/wp/v2/users/me' });
		await requestUtils.rest({
			path: `/wp/v2/users/${author.id}`,
			method: 'DELETE',
			params: { force: true, reassign: admin.id },
		});
	}
};
