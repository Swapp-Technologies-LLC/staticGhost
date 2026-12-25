const cheerio = require('cheerio');

/** Minutes to read a post, at 225 words a minute. Shared by the page and the search index. */
function readingTimeMinutes(html) {
  const words = cheerio.load(html || '').text().split(/\s+/).length;
  return Math.max(1, Math.ceil(words / 225));
}

module.exports = readingTimeMinutes;
