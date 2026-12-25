/**
 * 1 文ずつ翻訳した文を、間に空白を挟んで 1 つの文章にする。
 * 翻訳関数 1 つに複数の文を入れないため、説明文を複数の文で組むときに使う。
 *
 * @param {...string} sentences 翻訳済みの文
 * @return {string} 連結した文章
 */
export const joinSentences = (...sentences) => sentences.join(' ');
