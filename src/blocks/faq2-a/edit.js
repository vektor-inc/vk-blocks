import { InnerBlocks, useBlockProps } from '@wordpress/block-editor';
import { getInnerBlocksTemplate } from '@vkblocks/utils/inner-blocks-template';

export const TEMPLATE = [['core/paragraph']];

export default function FAQ2AEdit() {
	const blockProps = useBlockProps({
		className: 'vk_faq_content',
	});
	return (
		<dd {...blockProps}>
			<InnerBlocks
				templateLock={false}
				template={getInnerBlocksTemplate(TEMPLATE)}
			/>
		</dd>
	);
}
