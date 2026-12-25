import { __ } from '@wordpress/i18n';
import {
	PanelBody,
	BaseControl,
	SelectControl,
	Button,
	ToolbarGroup,
	ToolbarButton,
} from '@wordpress/components';
import {
	InspectorControls,
	useBlockProps,
	BlockControls,
} from '@wordpress/block-editor';
import ServerSideRender from '@wordpress/server-side-render';
import { useSelect } from '@wordpress/data';
import { addQueryArgs } from '@wordpress/url';
import { pencil } from '@wordpress/icons';

// usePosts は本ブロック専用のためローカル定義
const usePosts = (postType, query) => {
	return useSelect(
		(select) => {
			return (
				select('core').getEntityRecords(
					'postType',
					postType.slug,
					query
				) || []
			);
		},
		[postType, query]
	);
};

// パスワード保護の判定は content.protected を使う。password は context が edit のときしか返らないため。
// Use content.protected for password protection: password is returned only in the edit context.
const getPageLabel = (page) => {
	let label = page.title.rendered;
	if (page.status === 'private') {
		label += ` (${__('Private', 'vk-blocks')})`;
	}
	if (page.content?.protected) {
		label += ` (${__('Password Protected', 'vk-blocks')})`;
	}
	return label;
};

const getPagesSelect = (pages, currentTargetPost, selectedPage) => {
	const defaultSelect = [
		{
			label: __('Unspecified', 'vk-blocks'),
			value: -1,
		},
	];

	// 一覧に無い選択中のページ（非公開ページなど）を、読める場合は候補に足す。
	// Add the selected page to the candidates when it is readable but not in the list (such as a private page).
	const candidates = [...pages];
	if (
		selectedPage &&
		!candidates.some((page) => page.id === selectedPage.id)
	) {
		candidates.push(selectedPage);
	}

	// 選択リストから非公開・パスワード保護のページを除外する（現在選択中のページは除く）
	const availablePages = candidates.filter(
		(page) =>
			(page.status === 'publish' && !page.content?.protected) ||
			page.id === currentTargetPost
	);

	// 利用可能なページから選択オプションを作成する
	const pagesSelect = availablePages.map((page) => ({
		label:
			page.status === 'private' || page.content?.protected
				? getPageLabel(page)
				: page.title.rendered,
		value: page.id,
	}));

	// 読めない・取得中・削除済みの選択中ページは (#ID) で示し、選択が「Unspecified」に見えないようにする。
	// Show an unreadable, loading or deleted selected page as (#ID) so the selection does not look like "Unspecified".
	if (
		currentTargetPost > 0 &&
		!availablePages.some((page) => page.id === currentTargetPost)
	) {
		pagesSelect.push({
			label: `(#${currentTargetPost})`,
			value: currentTargetPost,
		});
	}

	return defaultSelect.concat(pagesSelect);
};

export default function PageContentEdit({
	attributes,
	setAttributes,
	clientId,
}) {
	const { TargetPost } = attributes;
	const isOutsidePostContent = useSelect(
		(select) => {
			const editor = select('core/editor');
			const blockEditor = select('core/block-editor');
			const renderingMode = editor?.getRenderingMode?.();
			const parents = blockEditor?.getBlockParentsByBlockName?.(
				clientId,
				'core/post-content'
			);
			return (
				renderingMode !== 'post-only' &&
				(!parents || parents.length === 0)
			);
		},
		[clientId]
	);
	const hasTargetPost = TargetPost !== -1;
	const editButtonLabel = __('Edit this area', 'vk-blocks');
	const toolbarEditButtonLabel = hasTargetPost
		? editButtonLabel
		: __('Select a page first to edit this area', 'vk-blocks');

	// 対象固定ページの編集画面を新規タブで開く
	const openTargetPostEdit = () => {
		if (!hasTargetPost) {
			return;
		}

		const url = addQueryArgs('post.php', {
			post: TargetPost,
			action: 'edit',
		});
		window.open(url, `vk-page-content-edit-${TargetPost}`);
	};

	// 一覧は公開済みのページだけを view で取得する。既定の edit や status への private の指定は、edit_pages・read_private_pages 権限のない投稿者・寄稿者に REST が拒否を返し、一覧を読み込めないため。
	// Fetch only published pages in the view context: the default edit context and a private status are rejected for authors and contributors without edit_pages and read_private_pages.
	const pages = usePosts(
		{ slug: 'page' },
		{ per_page: -1, status: 'publish', context: 'view' }
	);

	// 選択中のページは一覧と別に取得する。一覧に入らない非公開ページを、読める利用者（管理者など）に「(Private)」付きで示すため。
	// Fetch the selected page separately so users who can read private pages (such as administrators) see a private page, which is not in the list, with "(Private)".
	const selectedPage = useSelect(
		(select) =>
			TargetPost > 0
				? select('core').getEntityRecord(
						'postType',
						'page',
						TargetPost,
						{
							context: 'view',
						}
					)
				: null,
		[TargetPost]
	);

	const pagesSelect = getPagesSelect(pages, TargetPost, selectedPage);

	let editContent;
	if (TargetPost === -1) {
		editContent = (
			<div className="alert alert-warning text-center">
				{__(
					'Because no post is selected, The block Will not render',
					'vk-blocks'
				)}
			</div>
		);
	} else {
		editContent = (
			<ServerSideRender
				block="vk-blocks/page-content"
				attributes={attributes}
				urlQueryArgs={isOutsidePostContent ? { post_id: 0 } : undefined}
			/>
		);
	}

	const blockProps = useBlockProps();

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarButton
						icon={pencil}
						label={toolbarEditButtonLabel}
						showTooltip={true}
						disabled={!hasTargetPost}
						accessibleWhenDisabled
						onClick={openTargetPostEdit}
					/>
				</ToolbarGroup>
			</BlockControls>
			<InspectorControls>
				<PanelBody
					title={__('Page Setting', 'vk-blocks')}
					initialOpen={true}
				>
					<BaseControl id={'vb-call-01'}>
						<SelectControl
							label={__('Select Page', 'vk-blocks')}
							value={TargetPost}
							options={pagesSelect}
							onChange={(value) =>
								setAttributes({
									TargetPost: parseInt(value, 10),
								})
							}
						/>
					</BaseControl>
					<Button
						className="mt-2"
						variant="secondary"
						icon={pencil}
						aria-label={toolbarEditButtonLabel}
						disabled={!hasTargetPost}
						accessibleWhenDisabled
						onClick={openTargetPostEdit}
					>
						{editButtonLabel}
					</Button>
				</PanelBody>
			</InspectorControls>
			<div {...blockProps}>{editContent}</div>
		</>
	);
}
