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
module.exports = { nasaFeedPhoto };
