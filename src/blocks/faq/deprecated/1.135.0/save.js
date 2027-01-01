import { RichText, InnerBlocks, useBlockProps } from '@wordpress/block-editor';

export default function save({ attributes }) {
	const { heading, savedQuestionLabel, savedAnswerLabel } = attributes;
	return (
		<dl
			{...useBlockProps.save({
				className: `vk_faq [accordion_trigger_switch]`,
			})}
		>
			<RichText.Content
				tagName="dt"
				className={'vk_faq_title'}
				value={heading}
				aria-label={savedQuestionLabel}
			/>
			<dd className={`vk_faq_content`} aria-label={savedAnswerLabel}>
				<InnerBlocks.Content />
			</dd>
		</dl>
	);
}
