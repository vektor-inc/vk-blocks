import { InnerBlocks, useBlockProps } from '@wordpress/block-editor';

export default function save({ attributes }) {
	return (
		<dd
			{...useBlockProps.save({
				className: `vk_faq_content`,
				'aria-label': attributes.savedAriaLabel,
			})}
		>
			<InnerBlocks.Content />
		</dd>
	);
}
