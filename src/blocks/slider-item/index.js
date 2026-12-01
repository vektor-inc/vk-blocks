/**
 * Slider Item block
 *
 */
import { ReactComponent as Icon } from './icon.svg';

import deprecated from './deprecated/';
import edit, { TEMPLATE } from './edit';
import { getBlockTypeTemplateSettings } from '@vkblocks/utils/inner-blocks-template';
import metadata from './block.json';
import save from './save';

const { name } = metadata;

export { metadata, name };

export const settings = {
	icon: <Icon />,
	...getBlockTypeTemplateSettings(TEMPLATE),
	edit,
	save,
	deprecated,
};
