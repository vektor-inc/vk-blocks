import { describe, expect, it } from '@jest/globals';
import { getPreviewClassName } from '../../src/blocks/_pro/post-list-slider/preview-classes';

describe('Post List Slider preview classes', () => {
	it.each([
		[
			'only the zero bottom margin',
			'custom-slider vk_block-margin-0--margin-top vk_block-margin-0--margin-bottom',
			'custom-slider vk_block-margin-0--margin-bottom',
		],
		[
			'the zero bottom margin but not another bottom margin',
			'vk_block-margin-0--margin-bottom vk_block-margin-xl--margin-bottom',
			'vk_block-margin-0--margin-bottom',
		],
	])('keeps %s', (_name, className, expected) => {
		expect(getPreviewClassName(className)).toBe(expected);
	});

	it.each(['xxs', 'xs', 'sm', 'md', 'lg', 'xl', 'xxl'])(
		'removes %s margins already applied to the editor wrapper',
		(size) => {
			const className = `custom-slider\tvk_block-margin-${size}--margin-top\nvk_block-margin-${size}--margin-bottom other-class`;
			expect(getPreviewClassName(className)).toBe(
				'custom-slider other-class'
			);
		}
	);

	it.each([undefined, null, ''])('accepts empty classes: %s', (className) => {
		expect(getPreviewClassName(className)).toBe('');
	});

	it('preserves custom classes with names similar to margin utilities', () => {
		const className =
			'custom-slider prefix-vk_block-margin-xl--margin-top vk_block-margin-xl--margin-bottom-suffix';
		expect(getPreviewClassName(className)).toBe(className);
	});
});
