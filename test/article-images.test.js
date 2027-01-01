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

test('NOAA uses an attributed photograph from the same figure and rejects partner, stock and illustration credits', () => {
  const { noaaFeedPhoto } = require('../services/article-images');
  const url = 'https://www.noaa.gov/sites/default/files/styles/landscape_width_1275/public/2026-12/sea-lion.jpg?itok=a';
  const variant = 'https://www.noaa.gov/sites/default/files/styles/landscape_width_650px_webp/public/2026-12/sea-lion.jpg.webp?itok=b';
  const item = (credit, alt='Sea lion underwater') => ({ content: '<figure><img src="'+url+'" alt="'+alt+'" srcset="'+variant+' 650w"><figcaption><span class="credit">(Image credit: '+credit+')</span></figcaption></figure>' });
  assert.deepEqual(noaaFeedPhoto(item('NOAA Fisheries/David Huff')), {url:variant,credit:'NOAA Fisheries/David Huff'});
  assert.equal(noaaFeedPhoto(item('Getty Images')),null);
  assert.equal(noaaFeedPhoto(item('NOAA/CIRA')),null);
  assert.equal(noaaFeedPhoto(item('NOAA Fisheries','Holiday card')),null);
  assert.equal(noaaFeedPhoto({content:'<figure><img src="'+url+'"></figure><span class="credit">NOAA</span>'}),null);
});

test('DVIDS accepts exactly the official article photo thumbnail and rejects graphics or unrelated media', () => {
  const { dvidsFeedPhoto } = require('../services/article-images');
  const url = 'https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/2612/10181025/250w_q95.jpg';
  const item = value => ({ link:'https://www.dvidshub.net/news/582348/example', thumbnail:[{$:{url:value}}] });
  assert.deepEqual(dvidsFeedPhoto(item(url)), {url,credit:'DVIDS (official article photo)'});
  assert.equal(dvidsFeedPhoto(item(url.replace('/photos/','/graphics/'))),null);
  assert.equal(dvidsFeedPhoto(item(url.replace('d1ldvf68ux039x.cloudfront.net','example.com'))),null);
  assert.equal(dvidsFeedPhoto({...item(url),link:'https://example.com/news/1/test'}),null);
});
