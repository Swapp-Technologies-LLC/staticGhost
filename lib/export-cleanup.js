const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');

const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/i;

/**
 * Turns what the local Ghost instance returns into HTML that works once it is
 * hosted somewhere else. Ghost writes absolute URLs for its own address, so
 * without this step every uploaded image points at the author's computer.
 */
class ExportCleanup {
  constructor(options = {}) {
    this.ghostOrigin = ExportCleanup.originOf(options.ghostUrl || 'http://localhost:2368');
    this.assets = new Map();
    this.slugs = new Set(options.slugs || []);
  }

  static originOf(url) {
    try {
      return new URL(url).origin;
    } catch (err) {
      return '';
    }
  }

  /** Relative path for a URL on this computer, or the URL unchanged. */
  localize(url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch (err) {
      return url;
    }
    if (!/^https?:$/.test(parsed.protocol)) return url;
    const isGhost = parsed.origin === this.ghostOrigin;
    if (!isGhost && !LOOPBACK_HOST.test(parsed.hostname)) return url;

    const relative = parsed.pathname.replace(/^\/+/, '');
    if (relative.startsWith('content/')) {
      this.assets.set(relative, `${parsed.origin}${parsed.pathname}`);
      return relative;
    }
    // Files of the site itself, previewed from a local web server.
    if (relative.startsWith('assets/')) return relative;
    return url;
  }

  /** Like localize, plus links between posts, which become page files. */
  localizeLink(href) {
    const local = this.localize(href);
    if (local !== href) return local;
    let parsed;
    try {
      parsed = new URL(href);
    } catch (err) {
      return href;
    }
    if (parsed.origin !== this.ghostOrigin) return href;
    const slug = parsed.pathname.replace(/^\/+|\/+$/g, '');
    if (!slug) return `index.html${parsed.hash}`;
    return this.slugs.has(slug) ? `${slug}.html${parsed.hash}` : href;
  }

  localizeStyle(style) {
    return style.replace(/url\((['"]?)([^'")]+)\1\)/gi, (match, quote, url) => `url(${quote}${this.localize(url)}${quote})`);
  }

  localizeSrcset(srcset) {
    return srcset
      .split(/,\s+/)
      .map((candidate) => {
        const [url, ...size] = candidate.trim().split(/\s+/);
        return [this.localize(url), ...size].join(' ');
      })
      .join(', ');
  }

  /** Ghost appends ?ref=<its own host> to outbound links. */
  static stripLocalRef(href) {
    let parsed;
    try {
      parsed = new URL(href);
    } catch (err) {
      return href;
    }
    const ref = parsed.searchParams.get('ref');
    if (!ref || !LOOPBACK_HOST.test(ref.replace(/:\d+$/, ''))) return href;
    return href
      .replace(/([?&])ref=[^&#]*(&?)/, (match, lead, tail) => (tail ? lead : ''));
  }

  cleanHtml(html) {
    if (!html) return '';
    const $ = cheerio.load(html, null, false);
    $('[src]').each((i, el) => {
      $(el).attr('src', this.localize($(el).attr('src')));
    });
    $('[poster]').each((i, el) => {
      $(el).attr('poster', this.localize($(el).attr('poster')));
    });
    $('[srcset]').each((i, el) => {
      $(el).attr('srcset', this.localizeSrcset($(el).attr('srcset')));
    });
    $('[style]').each((i, el) => {
      $(el).attr('style', this.localizeStyle($(el).attr('style')));
    });
    $('a[href]').each((i, el) => {
      $(el).attr('href', this.localizeLink(ExportCleanup.stripLocalRef($(el).attr('href'))));
    });
    return $.html();
  }

  /** One paragraph, cut at a word boundary rather than mid-word. */
  static shortenExcerpt(text, max = 200) {
    const flat = String(text || '').replace(/\s+/g, ' ').trim();
    if (flat.length <= max) return flat;
    const cut = flat.slice(0, max);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[\s.,;:—-]+$/, '')}…`;
  }

  cleanPost(post) {
    return {
      ...post,
      html: this.cleanHtml(post.html),
      feature_image: post.feature_image ? this.localize(post.feature_image) : post.feature_image,
      // Kept long: the search page matches against it. Ghost cuts at 500.
      excerpt: ExportCleanup.shortenExcerpt(post.excerpt, 490)
    };
  }

  /** Copy every image the posts use into the export. Returns those that failed. */
  async downloadAssets(outputDir, fetchImpl = fetch) {
    const root = path.resolve(outputDir);
    const failed = [];
    for (const [relative, url] of this.assets) {
      const target = path.resolve(root, decodeURIComponent(relative));
      if (!target.startsWith(root + path.sep)) {
        failed.push(url);
        continue;
      }
      try {
        const res = await fetchImpl(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = Buffer.from(await res.arrayBuffer());
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, data);
      } catch (err) {
        // A copy from an earlier export is still good.
        if (!fs.existsSync(target)) failed.push(url);
      }
    }
    return failed;
  }
}

module.exports = ExportCleanup;
