import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import { createAuthor, loginAs, cleanUp } from './utils/author';

/**
 * 投稿者（edit_pages・manage_categories 権限なし）でも、子ページリスト・固定ページ本文・
 * カテゴリーバッジが固定ページやカテゴリーを読み込めることを、実際の REST で確認する（issue #3236）。
 * 既定の context=edit で問い合わせると、投稿者には REST が 403 を返し、候補や表示が空になっていた。
 * Verify with the real REST API that authors (without edit_pages and manage_categories) can load pages
 * and categories in Child Page List, Page Content and Category Badge (issue #3236). With the default
 * context=edit, REST returned 403 to authors and the candidates or the display were empty.
 */
test.describe('Blocks that load pages and terms for authors', () => {
	test('子ページリスト: 投稿者でも親ページを選べる', async ({
		admin,
		editor,
		page,
		requestUtils,
	}) => {
		const suffix = `childpage${Date.now()}`;
		const parentTitle = `Author child parent 3236 ${suffix}`;
		let parentPage;
		let childPage;
		let author;
		try {
			// 管理者として公開済みの親ページ・子ページと投稿者を用意し、投稿者でログインする。
			// As the admin, prepare a published parent page, its child page and an author, then log in as the author.
			parentPage = await requestUtils.createPage({
				title: parentTitle,
				status: 'publish',
			});
			childPage = await requestUtils.createPage({
				title: `Author child 3236 ${suffix}`,
				status: 'publish',
				parent: parentPage.id,
			});
			author = await createAuthor(requestUtils, suffix);
			await loginAs(page, author.username);

			// 投稿者で新規投稿を開き、子ページリストを入れて「Display conditions」を開く。
			// Open a new post as the author, insert Child Page List and open "Display conditions".
			await admin.createNewPost();
			await editor.insertBlock({ name: 'vk-blocks/child-page' });
			await editor.openDocumentSettingsSidebar();
			const panelToggle = page.getByRole('button', {
				name: 'Display conditions',
			});
			await panelToggle.click();
			// 「Parent」の見出しは選択欄と結び付いていないため、パネル内の唯一の選択欄を使う。
			// The "Parent" heading is not linked to the select, so use the only select in the panel.
			const parentSelect = page
				.locator('.components-panel__body', { has: panelToggle })
				.getByRole('combobox');

			// 親ページが候補に出て、選ぶと selectId が親のIDになる。
			// The parent page is listed, and selecting it sets selectId to the parent ID.
			await expect(
				parentSelect.locator('option', { hasText: parentTitle })
			).toHaveCount(1);
			await parentSelect.selectOption({ label: parentTitle });
			await expect
				.poll(
					async () =>
						(await editor.getBlocks())[0].attributes.selectId
				)
				.toBe(parentPage.id);
		} finally {
			await cleanUp(page, requestUtils, author, {
				pageIds: [childPage?.id, parentPage?.id],
			});
		}
	});

	test('カテゴリーバッジ: 投稿者でも投稿のカテゴリー名を表示する', async ({
		admin,
		editor,
		page,
		requestUtils,
	}) => {
		const suffix = `badge${Date.now()}`;
		const categoryName = `Author badge 3236 ${suffix}`;
		let category;
		let post;
		let author;
		try {
			// 管理者としてカテゴリーと投稿者を作り、そのカテゴリーを付けた投稿者の下書きを用意する。
			// 全件表示（maxDisplayCount: 0）では、カテゴリーを読めないと「(Auto)」の仮表示になる。
			// As the admin, create a category and an author, then prepare the author's draft with the category.
			// When all terms are shown (maxDisplayCount: 0), unreadable categories fall back to the "(Auto)" placeholder.
			category = await requestUtils.rest({
				path: '/wp/v2/categories',
				method: 'POST',
				data: { name: categoryName },
			});
			author = await createAuthor(requestUtils, suffix);
			post = await requestUtils.createPost({
				title: `Author badge post 3236 ${suffix}`,
				status: 'draft',
				author: author.id,
				categories: [category.id],
				content:
					'<!-- wp:vk-blocks/post-category-badge {"maxDisplayCount":0} /-->',
			});
			await loginAs(page, author.username);

			// 投稿者で下書きを開くと、バッジに仮表示ではなくカテゴリー名が出る。
			// Opening the draft as the author shows the category name, not the placeholder.
			await admin.editPost(post.id);
			await expect(
				editor.canvas.getByText(categoryName, { exact: true })
			).toBeVisible();
			await expect(
				editor.canvas.getByText('(Auto)', { exact: true })
			).toHaveCount(0);
		} finally {
			await cleanUp(page, requestUtils, author, {
				postIds: [post?.id],
				categoryIds: [category?.id],
			});
		}
	});

	test('固定ページ本文: 投稿者でも固定ページを選べる', async ({
		admin,
		editor,
		page,
		requestUtils,
	}) => {
		const suffix = `pagecontent${Date.now()}`;
		const pageTitle = `Author page content 3236 ${suffix}`;
		let targetPage;
		let author;
		try {
			// 管理者として公開済みの固定ページと投稿者を用意し、投稿者でログインする。
			// As the admin, prepare a published page and an author, then log in as the author.
			targetPage = await requestUtils.createPage({
				title: pageTitle,
				status: 'publish',
			});
			author = await createAuthor(requestUtils, suffix);
			await loginAs(page, author.username);

			// 投稿者で新規投稿を開き、固定ページ本文を入れる（「Page Setting」は最初から開いている）。
			// Open a new post as the author and insert Page Content ("Page Setting" is open by default).
			await admin.createNewPost();
			await editor.insertBlock({ name: 'vk-blocks/page-content' });
			await editor.openDocumentSettingsSidebar();
			const pageSelect = page.getByRole('combobox', {
				name: 'Select Page',
			});

			// 固定ページが候補に出て、選ぶと TargetPost がそのページのIDになる。
			// The page is listed, and selecting it sets TargetPost to its ID.
			await expect(
				pageSelect.locator('option', { hasText: pageTitle })
			).toHaveCount(1);
			await pageSelect.selectOption({ label: pageTitle });
			await expect
				.poll(
					async () =>
						(await editor.getBlocks())[0].attributes.TargetPost
				)
				.toBe(targetPage.id);
		} finally {
			await cleanUp(page, requestUtils, author, {
				pageIds: [targetPage?.id],
			});
		}
	});

	test('固定ページ本文: 投稿者が読めない非公開ページを選択済みのときは (#ID) で示す', async ({
		admin,
		editor,
		page,
		requestUtils,
	}) => {
		const suffix = `pcprivate${Date.now()}`;
		let privatePage;
		let author;
		try {
			// 管理者として非公開の固定ページ（投稿者には読めない）と投稿者を用意し、投稿者でログインする。
			// As the admin, prepare a private page (unreadable for authors) and an author, then log in as the author.
			privatePage = await requestUtils.createPage({
				title: `Private page content 3236 ${suffix}`,
				status: 'private',
			});
			author = await createAuthor(requestUtils, suffix);
			await loginAs(page, author.username);

			// 非公開ページを選択済みのブロックを投稿者で開く。
			// Open, as the author, a block whose selected page is the private page.
			await admin.createNewPost();
			await editor.insertBlock({
				name: 'vk-blocks/page-content',
				attributes: { TargetPost: privatePage.id },
			});
			await editor.openDocumentSettingsSidebar();
			const pageSelect = page.getByRole('combobox', {
				name: 'Select Page',
			});

			// 選択欄は「Unspecified」ではなく (#ID) を示し、保存値も変わらない。
			// The select shows (#ID), not "Unspecified", and the saved value stays.
			await expect(pageSelect).toHaveValue(String(privatePage.id));
			await expect(pageSelect.locator('option:checked')).toHaveText(
				`(#${privatePage.id})`
			);
			expect((await editor.getBlocks())[0].attributes.TargetPost).toBe(
				privatePage.id
			);
		} finally {
			await cleanUp(page, requestUtils, author, {
				pageIds: [privatePage?.id],
			});
		}
	});

	test('固定ページ本文: 管理者は選択済みの非公開・パスワード保護のページを注記付きで示す', async ({
		admin,
		editor,
		page,
		requestUtils,
	}) => {
		const suffix = `pcadmin${Date.now()}`;
		const privateTitle = `Private page content 3236 ${suffix}`;
		const protectedTitle = `Protected page content 3236 ${suffix}`;
		let privatePage;
		let protectedPage;
		try {
			// 管理者として非公開の固定ページと、パスワード保護の公開済み固定ページを用意する。
			// As the admin, prepare a private page and a published password-protected page.
			privatePage = await requestUtils.createPage({
				title: privateTitle,
				status: 'private',
			});
			protectedPage = await requestUtils.createPage({
				title: protectedTitle,
				status: 'publish',
				password: 'secret',
			});

			// 非公開ページを選択済みのブロックは「(Private)」付きで示す。
			// A block whose selected page is private shows it with "(Private)".
			await admin.createNewPost();
			await editor.insertBlock({
				name: 'vk-blocks/page-content',
				attributes: { TargetPost: privatePage.id },
			});
			await editor.openDocumentSettingsSidebar();
			const pageSelect = page.getByRole('combobox', {
				name: 'Select Page',
			});
			await expect(pageSelect.locator('option:checked')).toHaveText(
				`${privateTitle} (Private)`
			);

			// パスワード保護のページを選択済みのブロックは「(Password Protected)」付きで示す。
			// A block whose selected page is password protected shows it with "(Password Protected)".
			await editor.insertBlock({
				name: 'vk-blocks/page-content',
				attributes: { TargetPost: protectedPage.id },
			});
			await expect(pageSelect.locator('option:checked')).toHaveText(
				`${protectedTitle} (Password Protected)`
			);
		} finally {
			await cleanUp(page, requestUtils, undefined, {
				pageIds: [privatePage?.id, protectedPage?.id],
			});
		}
	});
});
