/**
 * WordPress dependencies
 */
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import {
	InspectorControls,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { PanelBody, Button } from '@wordpress/components';
import { switchToBlockType } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';

/**
 * Internal dependencies
 */
import { VkPanelIcon } from '@vkblocks/components/vk-icon';

/**
 * Guide panel shown below the core Excerpt block settings, for converting it to Dynamic Text.
 * 本体の抜粋ブロックの設定パネルの下に出す、ダイナミックテキストへの変換の案内
 *
 * @param {Object} props            Props.
 * @param {string} props.clientId   Client ID of the Excerpt block. 抜粋ブロックの clientId.
 * @param {Object} props.attributes Attributes of the Excerpt block. 抜粋ブロックの属性.
 *
 * @return {JSX.Element} Guide panel. 案内のパネル.
 */
function DynamicTextGuidePanel({ clientId, attributes }) {
	const { replaceBlocks } = useDispatch(blockEditorStore);
	const { getBlock } = useSelect(
		(select) => ({ getBlock: select(blockEditorStore).getBlock }),
		[]
	);

	// Replace the block using the Dynamic Text transforms (from core/post-excerpt)
	// ダイナミックテキストの transforms（core/post-excerpt から）を使って置き換える
	const convertToDynamicText = () => {
		const block = getBlock(clientId);
		if (!block) {
			return;
		}
		const newBlocks = switchToBlockType(block, 'vk-blocks/dynamic-text');
		if (newBlocks) {
			replaceBlocks(clientId, newBlocks);
		}
	};

	return (
		<InspectorControls>
			<PanelBody
				title={__(
					'To show the full excerpt or keep line breaks',
					'vk-blocks'
				)}
				icon={<VkPanelIcon />}
				initialOpen={false}
			>
				<p className={attributes?.moreText ? 'mb-1' : undefined}>
					{__(
						'To show the full excerpt or keep the line breaks you entered, convert this block to a Dynamic Text block.',
						'vk-blocks'
					)}
				</p>
				{!!attributes?.moreText && (
					<p>
						{__(
							'The “Read more” link text is not carried over.',
							'vk-blocks'
						)}
					</p>
				)}
				<Button variant="secondary" onClick={convertToDynamicText}>
					{__('Convert to Dynamic Text', 'vk-blocks')}
				</Button>
			</PanelBody>
		</InspectorControls>
	);
}

const withDynamicTextGuide = createHigherOrderComponent(
	(BlockEdit) => (props) => {
		if (props.name !== 'core/post-excerpt' || !props.isSelected) {
			return <BlockEdit {...props} />;
		}
		return (
			<>
				<BlockEdit {...props} />
				<DynamicTextGuidePanel
					clientId={props.clientId}
					attributes={props.attributes}
				/>
			</>
		);
	},
	'withDynamicTextGuide'
);

addFilter(
	'editor.BlockEdit',
	'vk-blocks/post-excerpt/dynamic-text-guide',
	withDynamicTextGuide
);
