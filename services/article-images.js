const { parseDocument, DomUtils } = require('htmlparser2');

// Only use photos actually embedded in the agency's own RSS article body. Never
// scrape the linked article, proxy images, or invent an image from its topic.
const nasaImageHosts = new Set(['www.nasa.gov', 'images-assets.nasa.gov', 'assets.science.nasa.gov']);
const hasClass = (node, name) => node.attribs?.class?.split(/\s+/).includes(name);
const nonPhoto = /\b(?:logo|icon|diagram|chart|infographic|illustration|rendering|rendered|drawing|artwork|artist.s (?:concept|impression)|simulation|stock photo)\b/i;
const thirdParty = /copyright|©|adobe|stock|flickr|getty|shutterstock|associated press|reuters|\bESA\b|\bCSA\b|\bJAXA\b|CC[- ]?BY/i;
function nasaPhotoUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !nasaImageHosts.has(url.hostname)) return '';
    const pathname = decodeURIComponent(url.pathname);
    if (!/\.(?:jpe?g|webp|avif|png)$/i.test(pathname) || nonPhoto.test(pathname.replace(/[_-]+/g, ' '))) return '';
    if (url.hostname === 'www.nasa.gov' && !pathname.startsWith('/wp-content/uploads/')) return '';
    if (url.hostname === 'images-assets.nasa.gov' && !pathname.startsWith('/image/')) return '';
    if (url.hostname === 'assets.science.nasa.gov' && !pathname.startsWith('/dynamicimage/assets/science/')) return '';
    return url.href;
  } catch { return ''; }
}

function nasaFeedPhoto(item) {
  const html = item['content:encoded'] || item.content;
  if (typeof html !== 'string' || html.length > 512_000) return null;
  const doc = parseDocument(html);
  for (const wrapper of DomUtils.findAll(node => hasClass(node, 'hds-media-wrapper'), doc.children)) {
    const pictures = DomUtils.findAll(node => node.name === 'img', wrapper.children);
    const credits = DomUtils.findAll(node => hasClass(node, 'hds-credits'), wrapper.children);
    // Do not guess which attribution belongs to which image.
    if (pictures.length !== 1 || credits.length !== 1) continue;
    const credit = DomUtils.textContent(credits[0]).replace(/\s+/g, ' ').trim().replace(/^Credit:\s*/i, '');
    if (!/^NASA(?:$|\/| Earth Observatory(?:\/|$)| [\w ]+ Center(?:\/|$))/i.test(credit) || credit.length > 160 || thirdParty.test(credit)) continue;
    const { src, srcset = '', alt = '' } = pictures[0].attribs || {};
    const original = nasaPhotoUrl(src);
    if (!original || nonPhoto.test(alt)) continue;
    // Select a smaller variant provided by the same article, never synthesize URLs.
    const alternatives = [...srcset.matchAll(/(\S+)\s+(\d+)w(?:\s*,\s*|$)/g)]
      .map(match => ({ url: nasaPhotoUrl(match[1]), width: Number(match[2]) }))
      .filter(candidate => candidate.url && candidate.width >= 320 && candidate.width <= 1200
        && new URL(candidate.url).pathname === new URL(original).pathname)
      .sort((a, b) => Math.abs(a.width - 720) - Math.abs(b.width - 720));
    return { url: alternatives[0]?.url || original, credit };
  }
  return null;
}

// NOAA's published RSS description includes the original figure, its caption,
// and image credit. Match within one figure and reject non-NOAA attribution.
function noaaPhotoUrl(value) {
  try {
    const url = new URL(value);
    if (url.origin !== 'https://www.noaa.gov' || url.username || url.password) return '';
    const path = decodeURIComponent(url.pathname);
    return /^\/sites\/default\/files\/(?:styles\/[^/]+\/public\/)?[^?#]+\.(?:jpe?g|webp|avif|png)$/i.test(path)
      && !nonPhoto.test(path.replace(/[_-]+/g, ' ')) && !thirdParty.test(path) ? url.href : '';
  } catch { return ''; }
}

function noaaFeedPhoto(item) {
  const html = item.content;
  if (typeof html !== 'string' || html.length > 512_000) return null;
  const doc = parseDocument(html);
  for (const figure of DomUtils.findAll(node => node.name === 'figure', doc.children)) {
    const pictures = DomUtils.findAll(node => node.name === 'img', figure.children);
    const credits = DomUtils.findAll(node => hasClass(node, 'credit'), figure.children);
    if (pictures.length !== 1 || credits.length !== 1) continue;
    const credit = DomUtils.textContent(credits[0]).replace(/\s+/g, ' ').trim().replace(/^\(?Image credit:\s*/i, '').replace(/\)$/, '');
    if (!/^NOAA(?:$|[ /])/i.test(credit) || credit.length > 160 || thirdParty.test(credit)
        || /\b(?:CIRA|CIRES|university|institute|cooperative|courtesy|partner|foundation|Inc\.|LLC)\b/i.test(credit)) continue;
    const { src, srcset = '', alt = '' } = pictures[0].attribs || {};
    const original = noaaPhotoUrl(src);
    if (!original || nonPhoto.test(alt) || /holiday card|greeting card|clip art/i.test(alt)) continue;
    const originalFile = new URL(original).pathname.split('/').at(-1);
    const alternatives = [...srcset.matchAll(/(\S+)\s+(\d+)w(?:\s*,\s*|$)/g)]
      .map(match => ({ url: noaaPhotoUrl(match[1]), width: Number(match[2]) }))
      .filter(candidate => candidate.url && candidate.width >= 320 && candidate.width <= 1000
        && new URL(candidate.url).pathname.split('/').at(-1).replace(/\.webp$/, '') === originalFile)
      .sort((a,b) => Math.abs(a.width-650) - Math.abs(b.width-650));
    return { url: alternatives[0]?.url || original, credit };
  }
  return null;
}

// DVIDS's official news RSS supplies article-specific public-use thumbnails.
// Accept the provider's photo rendition only, not graphics or arbitrary CDN links.
function dvidsFeedPhoto(item) {
  try {
    const article = new URL(item.link);
    if (article.origin !== 'https://www.dvidshub.net' || !/^\/news\/\d+\//.test(article.pathname)) return null;
    for (const node of Array.isArray(item.thumbnail) ? item.thumbnail : [item.thumbnail]) {
      const url = new URL(node?.$?.url || node?.url || '');
      if (url.origin === 'https://d1ldvf68ux039x.cloudfront.net' && !url.username && !url.password
          && /^\/thumbs\/photos\/\d{4}\/\d+\/\d+w_q\d+\.jpg$/i.test(url.pathname)) {
        return { url: url.href, credit: 'DVIDS (official article photo)' };
      }
    }
  } catch { /* Missing or invalid thumbnail */ }
  return null;
}

module.exports = { nasaFeedPhoto, noaaFeedPhoto, dvidsFeedPhoto };
