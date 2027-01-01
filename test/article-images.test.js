const { test } = require('node:test');
const assert = require('node:assert/strict');
const { nasaFeedPhoto } = require('../services/article-images');
const image = (url, credit, alt = 'Rocket photo') => ({ 'content:encoded': `<div class="hds-media-wrapper"><figure><img src="${url}" alt="${alt}" /></figure><figcaption><div class="hds-credits">${credit}</div></figcaption></div>` });
const sourceUrl = 'https://www.nasa.gov/wp-content/uploads/2026/12/rocket.jpg';
test('only agency-credited first-party photo URLs are returned; retain original credit', () => {
  assert.deepEqual(nasaFeedPhoto(image(sourceUrl, 'Credit: NASA/John Example')), { url: sourceUrl, credit: 'NASA/John Example' });
  for (const [url, credit, alt] of [
    ['https://example.com/image.jpg','NASA','Photo'],
    ['https://www.nasa.gov.evil.test/wp-content/uploads/rocket.jpg','NASA','Photo'],
    ['http://www.nasa.gov/wp-content/uploads/rocket.jpg','NASA','Photo'],
    ['https://someone@www.nasa.gov/wp-content/uploads/rocket.jpg','NASA','Photo'],
    ['https://www.nasa.gov/wp-content/uploads/rocket.jpg','NASA/Adobe Stock','Photo'],
    [sourceUrl,'Third-party photographer','Photo'],
    [sourceUrl,'','Photo'],
    [sourceUrl,'NASA','Chart of the orbit'],
    ['https://www.nasa.gov/wp-content/uploads/logo.png','NASA','Logo'],
  ]) assert.equal(nasaFeedPhoto(image(url, credit, alt)), null);
  assert.equal(nasaFeedPhoto({'content:encoded':'<img src="https://www.nasa.gov/wp-content/uploads/rocket.jpg">'}),null);
});
