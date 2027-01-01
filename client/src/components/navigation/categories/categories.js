const categories = [
  'World',
  'US',
  'Local',
  'Business',
  'Entertainment',
  'Sports',
  'Science',
  'Technology',
  'Health',
];

export default __PUBLIC_DEMO__
  ? categories.filter(category => !['World', 'Entertainment', 'Sports'].includes(category))
  : categories;
