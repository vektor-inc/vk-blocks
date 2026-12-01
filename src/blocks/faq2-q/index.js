/**
 * FAQ Question Block
 */
import { title } from '../../utils/example-data';
import { ReactComponent as Icon } from './icon.svg';
import edit, { TEMPLATE } from './edit';
import { getBlockTypeTemplateSettings } from '@vkblocks/utils/inner-blocks-template';
import metadata from './block.json';
import save from './save';
import deprecated from './deprecated/index';

const { name } = metadata;

export { metadata, name };

export const settings = {
	icon: <Icon />,
	example: {
		innerBlocks: [
			{
				name: 'core/paragraph',
				attributes: {
					content: title,
				},
			},
		],
	},
	...getBlockTypeTemplateSettings(TEMPLATE),
	edit,
	save,
	deprecated,
};
