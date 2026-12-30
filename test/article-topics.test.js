const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getArticleTopics, filterArticlesByTopic } = require('../client/src/utils/article-topics.mjs');

test('topic pills are bounded, unique and derived from actual words', () => {
  const article = { title: 'NASA scientists test quantum computing technology for a moon spacecraft', description: 'Research. Research. Research.' };
  assert.deepEqual(getArticleTopics(article), ['Space', 'Technology', 'Science']);
  assert.deepEqual(getArticleTopics({ title: 'The chairman discusses curtains' }), ['News']);
  assert.deepEqual(getArticleTopics({ title: 'Artificial intelligence research and computer science' }), ['Technology', 'Science']);
  assert.deepEqual(getArticleTopics({ title: 'Interest rates remain unchanged' }), ['Economy']);
});
test('source specialty supplies a conservative fallback when topic terms are absent', () => {
  assert.deepEqual(getArticleTopics({ title: 'December announcement', source: { id: 'federal-reserve' } }), ['Economy']);
  assert.deepEqual(getArticleTopics({ title: 'December announcement', source: { id: 'unknown' } }), ['News']);
});
test('topic filtering preserves order and only returns matching article pills', () => {
  const articles = [{ title: 'NASA spacecraft mission' }, { title: 'New medical research' }, { title: 'Technology research leads to new satellite' }];
  assert.deepEqual(filterArticlesByTopic(articles, 'Space'), [articles[0], articles[2]]);
  assert.equal(filterArticlesByTopic(articles, ''), articles);
  assert.deepEqual(filterArticlesByTopic(articles, 'Economy'), []);
});
