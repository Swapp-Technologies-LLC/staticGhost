
window.SEARCH_INDEX = [
  {
    "id": "open-late-thursdays",
    "title": "We’re open late on Thursdays",
    "url": "./open-late-thursdays.html",
    "excerpt": "From January, we stay open until nine on Thursdays.",
    "tags": "News",
    "published_at": "2026-12-28T12:00:00.000Z",
    "feature_image": "",
    "reading_time": 1
  },
  {
    "id": "weeknight-loaf",
    "title": "A weeknight loaf that needs no kneading",
    "url": "./weeknight-loaf.html",
    "excerpt": "Mix it after dinner, leave it overnight, and bake it the next evening.",
    "tags": "Bread, Recipes",
    "published_at": "2026-12-19T12:00:00.000Z",
    "feature_image": "",
    "reading_time": 1
  },
  {
    "id": "three-soups",
    "title": "Three soups for a cold week",
    "url": "./three-soups.html",
    "excerpt": "Lentil, leek and tomato, each from one pot.",
    "tags": "Recipes, Winter",
    "published_at": "2026-12-15T12:00:00.000Z",
    "feature_image": "",
    "reading_time": 1
  },
  {
    "id": "sourdough-starter",
    "title": "How to keep a sourdough starter alive",
    "url": "./sourdough-starter.html",
    "excerpt": "Feed it, name it, and forgive it when you go on holiday.",
    "tags": "Bread",
    "published_at": "2026-12-11T12:00:00.000Z",
    "feature_image": "",
    "reading_time": 1
  },
  {
    "id": "knife-skills-class",
    "title": "Your first knife skills class",
    "url": "./knife-skills-class.html",
    "excerpt": "What to bring, what we cover, and why we start with onions.",
    "tags": "Workshops",
    "published_at": "2026-12-08T12:00:00.000Z",
    "feature_image": "",
    "reading_time": 1
  },
  {
    "id": "stale-bread",
    "title": "What to do with stale bread",
    "url": "./stale-bread.html",
    "excerpt": "Crumbs, croutons and a pudding that is better than the loaf was.",
    "tags": "Bread, Leftovers",
    "published_at": "2026-12-04T12:00:00.000Z",
    "feature_image": "",
    "reading_time": 1
  }
];

function performSearch(query) {
  if (!query || query.trim() === '') return [];
  const q = query.toLowerCase();
  return window.SEARCH_INDEX.filter(item => 
    item.title.toLowerCase().includes(q) || 
    item.excerpt.toLowerCase().includes(q) ||
    item.tags.toLowerCase().includes(q)
  );
}
