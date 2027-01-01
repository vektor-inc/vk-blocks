import { InnerBlocks, useBlockProps } from '@wordpress/block-editor';

export default function save({ attributes }) {
	return (
		<dt
			{...useBlockProps.save({
				className: `vk_faq_title`,
				'aria-label': attributes.savedAriaLabel,
			})}
		>
			<InnerBlocks.Content />
		</dt>
	);
}
