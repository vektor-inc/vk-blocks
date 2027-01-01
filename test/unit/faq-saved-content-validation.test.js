/* eslint-disable jsdoc/check-tag-names */
/**
 * @jest-environment jsdom
 */
/* eslint-enable jsdoc/check-tag-names */
/* eslint-env jest */

// FAQ の aria-label（翻訳文）が保存内容に焼き付いていた投稿を、どの言語で開いても
// リカバリーを求められないことを固定する。#3448
// Pins down that posts with a translated aria-label baked into the saved FAQ markup need no
// block recovery, whatever language they are opened in. #3448

import {
	createBlock,
	parse,
	registerBlockType,
	serialize,
	unregisterBlockType,
} from "@wordpress/blocks";
import {
	metadata as faqMetadata,
	settings as faqSettings,
} from "../../src/blocks/faq";
import {
	metadata as faq2Metadata,
	settings as faq2Settings,
} from "../../src/blocks/faq2";
import {
	metadata as questionMetadata,
	settings as questionSettings,
} from "../../src/blocks/faq2-q";
import {
	metadata as answerMetadata,
	settings as answerSettings,
} from "../../src/blocks/faq2-a";
import "@wordpress/block-library/build-module/paragraph/init";

// 開いている人のロケールを差し替えるため、__() の訳文をテストから切り替えられるようにする
// Lets the test switch what __() returns, standing in for the reader's locale.
jest.mock("@wordpress/i18n", () => {
	const actual = jest.requireActual("@wordpress/i18n");
	const translate = (text) => globalThis.vkFaqTranslations?.[text] ?? text;
	return { ...actual, __: translate, _x: translate };
});

const LOCALES = {
	en: {},
	ja: { Question: "質問", Answer: "回答" },
};

// 保存内容に焼き付いていた値（英語・日本語・どの訳とも一致しない文字列・属性なし）
// Values baked into saved content: English, Japanese, one matching no translation, none.
const SAVED_LABELS = [
	["Question", "Answer"],
	["質問", "回答"],
	["ЯКИЙСЬ ПЕРЕКЛАД &amp; &quot;x&quot;", "ІНШИЙ ПЕРЕКЛАД"],
	[null, null],
];

const ariaLabel = (label) => (label === null ? "" : ` aria-label="${label}"`);

const classicFaq = (
	question,
	answer,
) => `<!-- wp:vk-blocks/faq {"className":"my-class"} -->
<dl class="wp-block-vk-blocks-faq vk_faq [accordion_trigger_switch] my-class" id="my-anchor"><dt class="vk_faq_title"${ariaLabel(
	question,
)}>見出し<strong>太字</strong></dt><dd class="vk_faq_content"${ariaLabel(
	answer,
)}><!-- wp:paragraph -->
<p>回答の本文</p>
<!-- /wp:paragraph --></dd></dl>
<!-- /wp:vk-blocks/faq -->`;

const newFaq = (question, answer) => `<!-- wp:vk-blocks/faq2 -->
<div class="wp-block-vk-blocks-faq2 vk_faq  [accordion_trigger_switch]"><div class="vk_faq-header"></div><dl class="vk_faq-body"><!-- wp:vk-blocks/faq2-q {"className":"q-class"} -->
<dt class="wp-block-vk-blocks-faq2-q vk_faq_title q-class" id="q-anchor"${ariaLabel(
	question,
)}><!-- wp:paragraph -->
<p>質問の本文</p>
<!-- /wp:paragraph --></dt>
<!-- /wp:vk-blocks/faq2-q -->

<!-- wp:vk-blocks/faq2-a {"className":"a-class"} -->
<dd class="wp-block-vk-blocks-faq2-a vk_faq_content a-class" id="a-anchor"${ariaLabel(
	answer,
)}><!-- wp:paragraph -->
<p>回答の本文</p>
<!-- /wp:paragraph --></dd>
<!-- /wp:vk-blocks/faq2-a --></dl><div class="vk_faq-footer"></div></div>
<!-- /wp:vk-blocks/faq2 -->`;

// 検証・移行の診断ログで jest-console が落ちないよう握りつぶす（成否は isValid で見る）
// Silences parser diagnostics; the outcome is asserted through isValid.
const parseQuietly = (content) => {
	/* eslint-disable no-console */
	const spies = ["error", "warn", "info", "log", "groupCollapsed"].map(
		(method) => jest.spyOn(console, method).mockImplementation(() => {}),
	);
	/* eslint-enable no-console */
	try {
		return parse(content);
	} finally {
		spies.forEach((spy) => spy.mockRestore());
	}
};

// 入れ子を含むすべてのブロックを一列にする / Flattens all blocks including inner ones.
const flatten = (blocks) =>
	blocks.flatMap((block) => [block, ...flatten(block.innerBlocks)]);

const invalidNames = (blocks) =>
	flatten(blocks)
		.filter((block) => !block.isValid)
		.map((block) => block.name);

describe("FAQ: 焼き付いた aria-label があってもリカバリー不要 / baked aria-labels need no recovery", () => {
	beforeAll(() => {
		// category は独自カテゴリが未登録のため core の 'text' に寄せる
		// The custom category is not registered under jest, so a core one is used.
		[
			[faqMetadata, faqSettings],
			[faq2Metadata, faq2Settings],
			[questionMetadata, questionSettings],
			[answerMetadata, answerSettings],
		].forEach(([metadata, settings]) => {
			registerBlockType(
				{ ...metadata, category: "text" },
				{ ...settings, edit: () => null },
			);
		});
	});

	afterAll(() => {
		["faq", "faq2", "faq2-q", "faq2-a"].forEach((name) =>
			unregisterBlockType(`vk-blocks/${name}`),
		);
	});

	afterEach(() => {
		delete globalThis.vkFaqTranslations;
	});

	describe.each(Object.keys(LOCALES))("開く言語 %s", (locale) => {
		beforeEach(() => {
			globalThis.vkFaqTranslations = LOCALES[locale];
		});

		it.each(SAVED_LABELS)("旧 FAQ（保存値 %s / %s）", (question, answer) => {
			const blocks = parseQuietly(classicFaq(question, answer));
			expect(invalidNames(blocks)).toEqual([]);

			// 移行で属性と中身が失われないこと / Nothing is lost by the migration.
			const [faq] = blocks;
			expect(faq.attributes).toEqual({
				heading: "見出し<strong>太字</strong>",
				anchor: "my-anchor",
				className: "my-class",
			});
			expect(faq.innerBlocks.map((block) => block.name)).toEqual([
				"core/paragraph",
			]);

			const saved = serialize(blocks);
			expect(saved).not.toContain("aria-label");
			expect(saved).toContain("回答の本文");
			expect(invalidNames(parseQuietly(saved))).toEqual([]);
		});

		it.each(SAVED_LABELS)("新 FAQ（保存値 %s / %s）", (q, a) => {
			const blocks = parseQuietly(newFaq(q, a));
			expect(invalidNames(blocks)).toEqual([]);

			const [question, answer] = blocks[0].innerBlocks;
			expect(question.attributes).toEqual({
				anchor: "q-anchor",
				className: "q-class",
			});
			expect(answer.attributes).toEqual({
				anchor: "a-anchor",
				className: "a-class",
			});
			expect(question.innerBlocks).toHaveLength(1);
			expect(answer.innerBlocks).toHaveLength(1);

			const saved = serialize(blocks);
			expect(saved).not.toContain("aria-label");
			expect(invalidNames(parseQuietly(saved))).toEqual([]);
		});
	});

	it("save の出力が言語で変わらない / the save output does not depend on the locale", () => {
		const outputs = Object.values(LOCALES).map((translations) => {
			globalThis.vkFaqTranslations = translations;
			return serialize([
				createBlock("vk-blocks/faq", { heading: "x" }),
				createBlock("vk-blocks/faq2-q"),
				createBlock("vk-blocks/faq2-a"),
			]);
		});
		expect(outputs[1]).toBe(outputs[0]);
		expect(outputs[0]).not.toContain("aria-label");
	});
});
