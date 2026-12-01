/**
 * Icon Outer Block
 */
import { ReactComponent as Icon } from './icon.svg';

import metadata from './block.json';
import edit, { TEMPLATE } from './edit';
import { getBlockTypeTemplateSettings } from '@vkblocks/utils/inner-blocks-template';
import save from './save';

const { name } = metadata;

export { metadata, name };

export const settings = {
	icon: <Icon />,
	styles: [],
	example: {
		innerBlocks: [
			{
				name: 'vk-blocks/icon',
			},
			{
				name: 'vk-blocks/icon',
			},
		],
	},
	...getBlockTypeTemplateSettings(TEMPLATE),
	edit,
	save,
};
