// Infer a small set of broad topics only from explicit headline/description words.
// A publisher's specialty is a fallback, not an assertion about every headline.
const rules = [
  ['Space', /\b(spacecraft|space station|astronauts?|artemis|mars rover|satellites?|moon|orbit|telescope|spaceflight|rocket)\b/i],
  ['Technology', /\b(cybersecurity|artificial intelligence|ai|software|quantum|semiconductors?|computing|computer|robotics|technology)\b/i],
  ['Economy', /\b(econom(y|ic|ics)|inflation|interest rates?|federal reserve|monetary policy|GDP|banking|markets?|employment|unemployment)\b/i],
  ['Climate & Earth', /\b(climate|earthquakes?|geolog(y|ical)|volcano(es)?|minerals?|floods?|groundwater|drought|wildfires?|carbon emissions|weather)\b/i],
  ['Health', /\b(health|medical|medicine|hospitals?|vaccines?|disease|cancer|patients?|clinical|drug safety)\b/i],
  ['Science', /\b(science|scientists?|research(ers)?|laborator(y|ies)|physics|measurements?|biology|chemistry)\b/i],
  ['Politics', /\b(elections?|congress|senate|legislation|president|parliament|government|supreme court)\b/i],
  ['Sports', /\b(football|baseball|basketball|soccer|tennis|hockey|olympics|championships?|athletes?)\b/i],
  ['Arts & Culture', /\b(films?|movies?|music|museum|theat(re|er)|art exhibition|concerts?|literature)\b/i],
  ['Education', /\b(schools?|college|universit(y|ies)|students?|education|teachers?)\b/i],
];

const specialty = {
  nasa: 'Science', 'federal-reserve': 'Economy', usgs: 'Climate & Earth',
  nist: 'Science', 'bbc-sport': 'Sports',
};

export function getArticleTopics(article) {
  const text = [article.title, article.description].filter(Boolean).join(' ');
  const topics = rules.filter(([, pattern]) => pattern.test(text)).map(([label]) => label);
  if (topics.length) return topics.slice(0, 3);
  return [article.source?.name === 'BBC Sport' ? 'Sports' : specialty[article.source?.id] || 'News'];
}

export function filterArticlesByTopic(articles, topic) {
  return topic ? articles.filter(article => getArticleTopics(article).includes(topic)) : articles;
}
