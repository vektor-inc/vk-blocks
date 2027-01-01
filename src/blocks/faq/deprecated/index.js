import save1_76_2 from './1.76.2/save';
import save1_135_0 from './1.135.0/save';

const blockAttributes = {
	heading: {
		type: 'string',
		source: 'html',
		selector: 'dt',
	},
	content: {
		type: 'string',
		source: 'html',
		selector: 'dd',
	},
};

// The saved aria-label is translated text, so rebuilding it in save() would not match in another
// language. Read the saved value and output it as is.
// 保存内容に焼き付いた aria-label は翻訳文のため、save で作り直すと開く言語によって一致しない。
// 保存された値をそのまま読んで出力する。
const blockAttributes1_135_0 = {
	heading: {
		type: 'string',
		source: 'html',
		selector: 'dt',
		role: 'content',
	},
	savedQuestionLabel: {
		type: 'string',
		source: 'attribute',
		selector: 'dt.vk_faq_title',
		attribute: 'aria-label',
	},
	savedAnswerLabel: {
		type: 'string',
		source: 'attribute',
		selector: 'dd.vk_faq_content',
		attribute: 'aria-label',
	},
};

const deprecated = [
	{
		apiVersion: 3,
		attributes: blockAttributes1_135_0,
		// Without supports, anchor is lost on migration.
		// supports を書かないと anchor が移行で失われる
		supports: {
			contentRole: true,
			html: false,
			anchor: true,
		},
		save: save1_135_0,
		migrate: ({ savedQuestionLabel, savedAnswerLabel, ...attributes }) =>
			attributes,
	},
	{
		attributes: {
			...blockAttributes,
		},
		save: save1_76_2,
	},
];
export default deprecated;
