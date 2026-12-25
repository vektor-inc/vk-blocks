import { useState, useEffect } from 'react';
import {
	ToolbarButton,
	Dropdown,
	CheckboxControl,
	Button,
	Tooltip,
	TextControl,
	RadioControl,
} from '@wordpress/components';
import { URLInput } from '@wordpress/block-editor';
import { __, sprintf } from '@wordpress/i18n';
import {
	link,
	linkOff,
	keyboardReturn,
	globe,
	copy,
	caution,
	Icon,
} from '@wordpress/icons';

import { formatLinkUrl } from './format-link-url';
import { useLinkTargetName } from './link-target-name';
import {
	useProtectedMetaKeyNotice,
	getProtectedMetaKeyNotice,
} from '@vkblocks/utils/protected-meta-key';

// コアの LinkControl と同じ __preview 系クラス・構造に合わせる（WP仕様に準拠）
const LinkPreview = ({
	linkUrl,
	linkTitle,
	icon,
	linkTarget,
	onRemove,
	onCopy,
	relAttribute,
	linkDescription,
}) => {
	// LinkToolbar 側の formatUrl と同じ判定で URL を整形する。
	// （`/foo` や `#section` などの相対パス・アンカーをそのまま素通しする）
	const displayURL = formatLinkUrl(linkUrl);
	const isUrlTitle = linkTitle === linkUrl;

	return (
		<div
			role="group"
			aria-label={__('Manage link', 'vk-blocks')}
			className={`block-editor-link-control__preview is-current is-rich is-preview${isUrlTitle ? ' is-url-title' : ''}`}
		>
			<div
				className="block-editor-link-control__link-information"
				role="figure"
				aria-label={__('Link information', 'vk-blocks')}
			>
				<div className="block-editor-link-control__preview-icon">
					{icon}
				</div>
				<div className="block-editor-link-control__preview-details">
					<a
						className="components-external-link block-editor-link-control__preview-title"
						href={displayURL}
						target={linkTarget}
						rel={relAttribute}
						{...(linkDescription
							? { 'aria-label': linkDescription }
							: {})}
					>
						{linkTitle}
					</a>
					<span className="block-editor-link-control__preview-info">
						{linkUrl}
					</span>
				</div>
			</div>
			<Tooltip text={__('Deleting Link', 'vk-blocks')}>
				<Button
					icon={linkOff}
					label={__('Deleting Link', 'vk-blocks')}
					onClick={onRemove}
					size="compact"
					className="has-icon"
				/>
			</Tooltip>
			<Tooltip
				text={sprintf(
					// translators: %s is the link URL
					__('Copy link: %s', 'vk-blocks'),
					linkUrl
				)}
			>
				<Button
					icon={copy}
					label={__('Copy link', 'vk-blocks')}
					onClick={() => onCopy(linkUrl)}
					size="compact"
					className="has-icon"
				/>
			</Tooltip>
		</div>
	);
};

const LinkToolbar = (props) => {
	const {
		linkUrl,
		setLinkUrl,
		linkTarget,
		setLinkTarget,
		linkDescription,
		setLinkDescription,
		relAttribute,
		setRelAttribute,
		// クエリループ内での「投稿へのリンク」用（任意）
		isDescendentOfQueryLoop,
		linkToPost,
		setLinkToPost,
		// クエリループ内での「カスタムフィールドURL」用（任意・button のみが渡す）
		linkToCustomField,
		setLinkToCustomField,
		customFieldName,
		setCustomFieldName,
	} = props;
	const [isOpen, setIsOpen] = useState(false);
	const [linkTitle, setLinkTitle] = useState('');
	const [icon, setIcon] = useState(null);
	const [isSnackbarVisible, setSnackbarVisible] = useState(false);
	const [isSubmitDisabled, setSubmitDisabled] = useState(true);
	const [ariaMessage, setAriaMessage] = useState('');
	// カスタムフィールド名が内部用（公開ページで使えない）か。入力中に切り替わったときは注意書きを読み上げる。
	// 名前の入力欄を出すモード（リンク先がカスタムフィールド）の間だけ、問い合わせと読み上げをする
	// Whether the custom field name is internal ( cannot be used on the public page ). The notice is announced when typing turns it internal.
	// Asks and announces only while the mode that shows the name input ( link to the custom field ) is on.
	const isProtectedCustomField = useProtectedMetaKeyNotice(
		customFieldName,
		!!linkToCustomField && typeof setCustomFieldName === 'function'
	);

	useEffect(() => {
		if (linkUrl) {
			const formattedUrl = formatLinkUrl(linkUrl);
			const isExternalLink =
				!formattedUrl.startsWith(window.location.origin) &&
				!formattedUrl.startsWith('#'); // 外部リンクかどうか判定

			// 外部リンクの場合はプレビュー（タイトル取得）をスキップする
			if (!isExternalLink) {
				const fetchTitle = function (url) {
					if (url.startsWith('#')) {
						return Promise.resolve(url); // アンカーリンクの場合はそのまま返す
					}
					return fetch(url, { method: 'GET' })
						.then((response) => response.text())
						.then((text) => {
							const titleMatch = text.match(
								/<title>(.*?)<\/title>/i
							);
							return titleMatch ? titleMatch[1] : url;
						})
						.catch(() => {
							return url;
						});
				};

				fetchTitle(formattedUrl).then((title) => {
					setLinkTitle(title);
				});
			} else {
				// 外部リンクの場合はそのままリンクURLをタイトルとして設定する
				setLinkTitle(formattedUrl);
			}

			// アイコン設定
			if (isExternalLink) {
				setIcon(globe); // 外部リンクの場合は地球アイコン
			} else if (formattedUrl.startsWith('#')) {
				setIcon(globe); // アンカーリンクにも地球アイコンを使用
			} else {
				try {
					const domain = new URL(formattedUrl).origin;
					const faviconUrl = `${domain}/favicon.ico`;
					setIcon(<img src={faviconUrl} alt="" />);
				} catch {
					setIcon(link); // URLが無効な場合はリンクアイコンを使用
				}
			}
		}
	}, [linkUrl]);

	useEffect(() => {
		setSubmitDisabled(!linkUrl || linkUrl.trim() === '');
	}, [linkUrl]);

	const handleToggle = () => {
		if (!isOpen) {
			setIsOpen(true);
		} else if (linkUrl === '') {
			setIsOpen(false);
		}
	};

	const handleRemove = () => {
		setLinkUrl('');
		setLinkTarget('');
		if (typeof setLinkToPost === 'function') {
			setLinkToPost(false);
		}
		if (typeof setLinkToCustomField === 'function') {
			setLinkToCustomField(false);
		}
		setIsOpen(false);
	};

	// クエリループ内で「投稿へのリンク」を出せるか（既存）
	const showLinkToPostChoice =
		isDescendentOfQueryLoop &&
		linkToPost !== undefined &&
		typeof setLinkToPost === 'function';
	// button だけが渡す「カスタムフィールドURL」を出せるか。
	// MVP は linkToPost と同じくクエリループ内に限定する。他ブロックは prop 未指定で false。
	const showCustomFieldChoice =
		isDescendentOfQueryLoop &&
		linkToCustomField !== undefined &&
		typeof setLinkToCustomField === 'function';
	// 「リンク先の選択」ラジオ自体を出すか（post か customField のどちらかが出せるなら出す）。
	const showLinkDestinationChoice =
		showLinkToPostChoice || showCustomFieldChoice;
	const isLinkToPostMode = !!linkToPost;
	const isCustomFieldMode = !!linkToCustomField;
	// 動的リンク（投稿リンク or カスタムフィールドURL）モードでは生URL入力・プレビューを出さない。
	const isDynamicMode = isLinkToPostMode || isCustomFieldMode;
	// 説明欄と補足は、説明を持つブロックで、動的リンクでないときに出す（URL が空でも補足を出す）。
	const showDescriptionField =
		!isDynamicMode &&
		linkDescription !== undefined &&
		typeof setLinkDescription === 'function';
	const isDescriptionEmpty = !linkDescription?.trim();
	// 名前を確かめるのは、説明が空で URL があるときだけ。
	const shouldResolveName =
		showDescriptionField && isDescriptionEmpty && !!linkUrl?.trim();
	const targetName = useLinkTargetName(
		linkUrl,
		shouldResolveName,
		window.vk_blocks_params?.home_url
	);
	const needsDescription = shouldResolveName && targetName?.name === null;
	const descriptionHelp = (
		<>
			{needsDescription && (
				<span className="vk-block-editor-link-description-warning">
					<Icon icon={caution} size={16} aria-hidden="true" />
					{__('Not entered yet.', 'vk-blocks')}
				</span>
			)}
			<span className="vk-block-editor-link-description-help">
				{__(
					'Screen readers read this text as the name of the link.',
					'vk-blocks'
				)}
			</span>
			{targetName?.name && isDescriptionEmpty ? (
				<>
					<span className="vk-block-editor-link-description-help">
						{sprintf(
							/* translators: %s: Title of the linked post or page. */
							__(
								'If this is left blank, screen readers read the title of the linked page, “%s”.',
								'vk-blocks'
							),
							targetName.name
						)}
					</span>
					<span className="vk-block-editor-link-description-help">
						{__(
							'If the title alone cannot tell this link apart, such as when several links go to the same page, enter a name.',
							'vk-blocks'
						)}
					</span>
				</>
			) : (
				<span className="vk-block-editor-link-description-help">
					{__(
						'Enter words that tell where the link goes (e.g. About us).',
						'vk-blocks'
					)}
				</span>
			)}
		</>
	);

	// ラジオの現在値（排他）。customField を最優先で判定する。
	let currentDestination = 'url';
	if (isCustomFieldMode) {
		currentDestination = 'customField';
	} else if (isLinkToPostMode) {
		currentDestination = 'post';
	}

	// リンク先を排他的に切り替える。2つの排他 bool が同時に true にならないよう、
	// 常に「選ばれたモードだけ true・他は false」で両方の setter を呼ぶ。
	const applyLinkDestination = (value) => {
		if (typeof setLinkToPost === 'function') {
			setLinkToPost(value === 'post');
		}
		if (typeof setLinkToCustomField === 'function') {
			setLinkToCustomField(value === 'customField');
		}
	};

	// ブロックがクエリループ外に移ったら「投稿へのリンク」を解除する
	useEffect(() => {
		if (
			!showLinkToPostChoice &&
			linkToPost &&
			typeof setLinkToPost === 'function'
		) {
			setLinkToPost(false);
		}
	}, [showLinkToPostChoice, linkToPost, setLinkToPost]);

	// ブロックがクエリループ外に移ったら「カスタムフィールドURL」を解除する
	useEffect(() => {
		if (
			!showCustomFieldChoice &&
			linkToCustomField &&
			typeof setLinkToCustomField === 'function'
		) {
			setLinkToCustomField(false);
		}
	}, [showCustomFieldChoice, linkToCustomField, setLinkToCustomField]);

	// リンクが設定されているか（ツールバーアイコンの反転・is-pressed に使用）
	const hasLink =
		!!linkToPost ||
		!!linkToCustomField ||
		!!(linkUrl && typeof linkUrl === 'string' && linkUrl.trim() !== '');

	const handleCopy = function (url) {
		// `#` や `/` などの素通し条件は formatLinkUrl 内で一元管理する
		const formattedUrl = formatLinkUrl(url);
		if (typeof window !== 'undefined' && window.navigator.clipboard) {
			window.navigator.clipboard
				.writeText(formattedUrl)
				.then(() => {
					setAriaMessage(
						__('Link copied to clipboard.', 'vk-blocks')
					);
					setSnackbarVisible(true);
					setTimeout(() => setSnackbarVisible(false), 3000);
				})
				.catch(() => {
					// console.error('Failed to copy: ', error);
				});
		} else {
			// Clipboard API がサポートされていない場合のフォールバック
			const textArea = document.createElement('textarea');
			textArea.value = formattedUrl;
			document.body.appendChild(textArea);
			textArea.focus();
			textArea.select();
			document.execCommand('copy');
			document.body.removeChild(textArea);
			setAriaMessage(__('Link copied to clipboard.', 'vk-blocks'));
			setSnackbarVisible(true);
			setTimeout(() => setSnackbarVisible(false), 3000);
		}
	};

	const handleSubmit = () => {
		if (linkUrl) {
			setLinkUrl(formatLinkUrl(linkUrl));
		}
	};

	const handleRelChange = (type, checked) => {
		const rel = relAttribute ? relAttribute.split(' ') : [];
		if (checked) {
			rel.push(type);
		} else {
			const index = rel.indexOf(type);
			if (index !== -1) {
				rel.splice(index, 1);
			}
		}
		setRelAttribute(rel.join(' '));
	};

	return (
		<>
			<Dropdown
				popoverProps={{ placement: 'bottom-start' }}
				renderToggle={({ isOpen, onToggle }) => {
					const setLink = () => {
						if (isOpen) {
							// 開いている状態でクリック＝「Unlink」→ リンクを解除して閉じる
							handleRemove();
							onToggle();
						} else {
							handleToggle();
							onToggle();
						}
					};
					// 開いている間のボタンは、押すとリンクを解除する。名前は「Unlink」のままにし、点も付けない（注意はポップオーバーの中に出る）。
					const showMissingDescription = needsDescription && !isOpen;
					let buttonLabel = isOpen
						? __('Unlink', 'vk-blocks')
						: __('Input Link URL', 'vk-blocks');
					if (showMissingDescription) {
						buttonLabel = __(
							'Input Link URL (link description not entered)',
							'vk-blocks'
						);
					}

					return (
						<ToolbarButton
							aria-expanded={isOpen}
							icon={isOpen ? linkOff : link}
							isActive={hasLink}
							label={buttonLabel}
							onClick={setLink}
							className={`vk-block-editor-link-toolbar-button ${hasLink ? 'is-pressed' : ''} ${showMissingDescription ? 'has-missing-description' : ''}`}
						/>
					);
				}}
				renderContent={({ onClose }) => (
					<div className="vk-block-editor-link-toolbar-popover block-editor-link-control">
						{showLinkDestinationChoice && (
							<div className="vk-block-editor-link-destination-choice">
								<RadioControl
									label={__('Link destination', 'vk-blocks')}
									selected={currentDestination}
									options={[
										...(showLinkToPostChoice
											? [
													{
														label: __(
															'Link to post',
															'vk-blocks'
														),
														value: 'post',
													},
												]
											: []),
										...(showCustomFieldChoice
											? [
													{
														label: __(
															'Custom field URL',
															'vk-blocks'
														),
														value: 'customField',
													},
												]
											: []),
										{
											label: __(
												'Specify URL',
												'vk-blocks'
											),
											value: 'url',
										},
									]}
									onChange={(value) =>
										applyLinkDestination(value)
									}
								/>
							</div>
						)}
						{isCustomFieldMode &&
							typeof setCustomFieldName === 'function' && (
								<div className="vk-block-editor-link-destination-custom-field">
									<TextControl
										label={__(
											'Custom Field Name',
											'vk-blocks'
										)}
										value={customFieldName || ''}
										onChange={(value) =>
											setCustomFieldName(value)
										}
										help={
											// 内部用の名前のときは、説明を注意書きに差し替える / For an internal name, replace the help with the notice.
											isProtectedCustomField
												? getProtectedMetaKeyNotice()
												: __(
														'The link points to the URL stored in this custom field of each post.',
														'vk-blocks'
													)
										}
									/>
								</div>
							)}
						{!isDynamicMode && linkUrl && (
							// LinkPreview には生の linkUrl を渡し、表示用 URL の整形は LinkPreview 内部の formatLinkUrl に一任する
							// （二重呼び出しを避け、プレゼンテーション層に責務を統一する）
							<LinkPreview
								linkUrl={linkUrl}
								linkTitle={linkTitle}
								icon={icon}
								linkTarget={linkTarget}
								onRemove={handleRemove}
								onCopy={handleCopy}
							/>
						)}
						<form
							className="vk-block-editor-link-toolbar-form"
							onSubmit={(e) => {
								e.preventDefault();
								handleSubmit();
								onClose();
							}}
						>
							{(!showLinkDestinationChoice || !isDynamicMode) && (
								<div className="vk-block-editor-link-toolbar-section vk-block-editor-link-toolbar-section-url">
									<div className="vk-block-editor-url-input-wrapper">
										<URLInput
											__nextHasNoMarginBottom
											value={linkUrl}
											onChange={(value) =>
												setLinkUrl(value)
											}
										/>
										<Button
											icon={keyboardReturn}
											label={__('Submit', 'vk-blocks')}
											type="submit"
											disabled={isSubmitDisabled}
										/>
									</div>
								</div>
							)}
							{showDescriptionField && (
								<div className="vk-block-editor-link-toolbar-section vk-block-editor-link-toolbar-section-description">
									<TextControl
										label={__(
											'Accessibility link description',
											'vk-blocks'
										)}
										help={descriptionHelp}
										value={linkDescription}
										onChange={(value) =>
											setLinkDescription(value)
										}
									/>
								</div>
							)}
							<div className="vk-block-editor-link-toolbar-section vk-block-editor-link-toolbar-section-options">
								<CheckboxControl
									label={__('Open link new tab', 'vk-blocks')}
									checked={linkTarget === '_blank'}
									onChange={(checked) =>
										setLinkTarget(checked ? '_blank' : '')
									}
								/>
								{relAttribute !== undefined &&
									typeof setRelAttribute === 'function' && (
										<>
											<CheckboxControl
												label={__(
													'Add noreferrer',
													'vk-blocks'
												)}
												checked={
													relAttribute.includes(
														'noreferrer'
													) || false
												}
												onChange={(checked) =>
													handleRelChange(
														'noreferrer',
														checked
													)
												}
											/>
											<CheckboxControl
												label={__(
													'Add nofollow',
													'vk-blocks'
												)}
												checked={
													relAttribute.includes(
														'nofollow'
													) || false
												}
												onChange={(checked) =>
													handleRelChange(
														'nofollow',
														checked
													)
												}
											/>
										</>
									)}
							</div>
						</form>
					</div>
				)}
			/>
			{isSnackbarVisible && (
				<div
					aria-live="polite"
					style={{
						position: 'fixed',
						bottom: '-3.5rem',
						right: '0',
						zIndex: 9999,
						background: '#000',
						color: '#fff',
						padding: '10px',
						borderRadius: '4px',
						fontSize: '12px',
						lineHeight: '1.2',
					}}
				>
					{__('Link copied to clipboard.', 'vk-blocks')}
				</div>
			)}
			<div
				aria-live="polite"
				style={{
					position: 'absolute',
					width: '1px',
					height: '1px',
					margin: '-1px',
					padding: '0',
					overflow: 'hidden',
					clip: 'rect(0,0,0,0)',
					border: '0',
				}}
			>
				{ariaMessage}
			</div>
		</>
	);
};

export default LinkToolbar;
