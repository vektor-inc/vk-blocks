/**
 * 子ブロックの初期配置（template）の渡し先を、WordPress のバージョンで出し分ける。
 * Switches where the initial inner blocks (template) are passed, depending on the WordPress version.
 *
 * WordPress 7.2 で InnerBlocks / useInnerBlocksProps の template の指定が非推奨になり、
 * registerBlockType() に渡すブロックの設定で宣言する形に変わった。
 * 7.1 以前のブロックエディタはブロックの設定の template を読まないため、従来どおり InnerBlocks に渡す。
 * In WordPress 7.2, the template prop of InnerBlocks / useInnerBlocksProps was deprecated in favor of
 * a template declared in the block type settings. The block editor of 7.1 or earlier does not read
 * the block type template, so it is still passed to InnerBlocks there.
 */

/**
 * ブロックの設定で template を宣言できる WordPress（7.2 以降）かを返す。
 * Returns whether WordPress (7.2 or later) supports a template declared in the block type settings.
 *
 * 判定は PHP 側で行い、vk_blocks_params から受け取る。受け取れない場合は 7.1 以前として扱う。
 * The check is done in PHP and passed through vk_blocks_params. If it is not available, it is treated as 7.1 or earlier.
 *
 * @return {boolean} 7.2 以降なら true。 / True on 7.2 or later.
 */
export const isBlockTypeTemplateSupported = () =>
	typeof window !== 'undefined' &&
	!!window.vk_blocks_params?.is_block_type_template_supported;

/**
 * InnerBlocks / useInnerBlocksProps の template に渡す値を返す。
 * Returns the value to pass to the template prop of InnerBlocks / useInnerBlocksProps.
 *
 * @param {Array} template 子ブロックの初期配置。 / Initial inner blocks.
 * @return {Array|undefined} 7.1 以前は template、7.2 以降は undefined。 / The template on 7.1 or earlier, undefined on 7.2 or later.
 */
export const getInnerBlocksTemplate = (template) =>
	isBlockTypeTemplateSupported() ? undefined : template;

/**
 * registerBlockType() に渡すブロックの設定に加える template を返す。
 * Returns the template entry to add to the block type settings passed to registerBlockType().
 *
 * @param {Array} template 子ブロックの初期配置。 / Initial inner blocks.
 * @return {Object} 7.2 以降は { template }、7.1 以前は空のオブジェクト。 / { template } on 7.2 or later, an empty object on 7.1 or earlier.
 */
export const getBlockTypeTemplateSettings = (template) =>
	isBlockTypeTemplateSupported() ? { template } : {};
