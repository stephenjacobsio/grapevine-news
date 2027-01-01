const { parseDocument, DomUtils } = require('htmlparser2');

const mayorUrl = 'https://mayor.lacity.gov/press';
const hasClass = (node, value) => (node.attribs?.class || '').split(/\s+/).includes(value);
const descendants = (node, predicate) => DomUtils.findAll(predicate, node.children || []);

// Read the official press index only. Never fetch the article bodies.
function mayorPressItems(html) {
  const root = parseDocument(html);
  const lists = descendants(root, node => hasClass(node, 'view-id-pressroomview'));
  if (!lists.length) throw new Error('Local press index temporarily unavailable');
  const items = [];
  for (const list of lists) {
    for (const content of descendants(list, node => hasClass(node, 'view-content'))) {
      for (const entry of descendants(content, node => node.name === 'li')) {
        const anchor = descendants(entry, node => node.name === 'a')[0];
        const date = descendants(entry, node => node.name === 'small')[0];
        if (!anchor || !date) continue;
        const title = DomUtils.textContent(anchor).trim();
        const match = DomUtils.textContent(date).match(/Posted on (\d{1,2})\/(\d{1,2})\/(\d{4})/);
        let link;
        try { link = new URL(anchor.attribs.href, mayorUrl); } catch { continue; }
        if (!title || !match || link.origin !== 'https://mayor.lacity.gov' || !/^\/news\/[^/]+\/?$/.test(link.pathname)) continue;
        const [, month, day, year] = match;
        const published = year + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0');
        if (Number.isNaN(Date.parse(published)) || new Date(published).toISOString().slice(0,10) !== published) continue;
        items.push({ title, link: link.href, isoDate: published });
      }
    }
  }
  if (!items.length) throw new Error('Local press index temporarily unavailable');
  return items;
}

const localPublishers = [
  { id: 'la-mayor', name: 'Los Angeles Mayor’s Office', url: mayorUrl, includeImages: false,
    feeds: { local: mayorUrl }, readIndex: mayorPressItems },
  { id: 'la-county-district-5', name: 'LA County Fifth District', url: 'https://kathrynbarger.lacounty.gov/',
    includeImages: false, feeds: { local: 'https://kathrynbarger.lacounty.gov/feed/' } },
];

module.exports = { localPublishers, mayorPressItems };
