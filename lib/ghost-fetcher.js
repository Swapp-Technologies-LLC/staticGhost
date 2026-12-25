const fetchApi = typeof fetch !== 'undefined' ? fetch : require('http');

class GhostFetcher {
  constructor(options = {}) {
    this.baseUrl = (options.baseUrl || 'http://localhost:2368').replace(/\/$/, '');
    this.apiKey = options.apiKey || '';
  }

  async testConnection() {
    try {
      const url = this.apiKey
        ? `${this.baseUrl}/ghost/api/content/posts/?key=${this.apiKey}&limit=1`
        : `${this.baseUrl}/`;
      
      const response = await fetchApi(url, { timeout: 5000 });
      if (response.ok || response.status === 200 || response.status === 301) {
        return { success: true, message: `Successfully connected to Ghost at ${this.baseUrl}` };
      } else {
        return { success: false, message: `Server returned status ${response.status}` };
      }
    } catch (error) {
      return { success: false, message: `Connection failed: ${error.message}` };
    }
  }

  /**
   * Every published post, or an error. Never a partial list and never sample
   * posts: the caller writes the result into what may be a live website.
   */
  async fetchAllPosts() {
    if (!this.apiKey) throw new Error('A Ghost Content API key is needed to export posts.');

    const posts = new Map();
    let total = 0;
    let page = 1;
    while (page) {
      const data = await this.fetchPostPage(page);
      data.posts.forEach(post => posts.set(post.id, post));
      const { next, total: reported } = data.meta.pagination;
      total = reported;
      if (next && next <= page) throw new Error('Ghost sent its pages of posts out of order. Nothing was exported.');
      page = next;
    }

    if (posts.size !== total) {
      throw new Error(`Ghost reports ${total} posts but sent ${posts.size}. Nothing was exported. If posts were being edited, try again.`);
    }
    if (total === 0) {
      throw new Error('This blog has no published posts yet. Nothing was exported.');
    }
    return Array.from(posts.values());
  }

  /** Ghost 6 returns at most 100 posts per request and ignores limit=all. */
  async fetchPostPage(page) {
    const query = `key=${this.apiKey}&include=tags,authors&limit=100&page=${page}&order=published_at%20desc,id%20desc`;
    let data;
    try {
      const res = await fetchApi(`${this.baseUrl}/ghost/api/content/posts/?${query}`);
      if (!res.ok) throw new Error(`Ghost answered with status ${res.status}`);
      data = await res.json();
    } catch (err) {
      throw new Error(`Could not read page ${page} of the posts from Ghost (${err.message}). Nothing was exported.`);
    }
    if (!data || !Array.isArray(data.posts) || !data.meta || !data.meta.pagination) {
      throw new Error(`Ghost sent an unexpected answer for page ${page} of the posts. Nothing was exported.`);
    }
    return data;
  }

  /** Made-up posts for previewing a layout before a key is set up. */
  getMockPosts() {
    return [
      {
        id: '1',
        title: 'Top Recommended Tech Products & Accessories (2026)',
        slug: 'top-recommended-tech-products',
        html: `
          <p>Welcome to our official product recommendations! Check out these top deals below:</p>
          <h2>Featured Products</h2>
          <p>Here is our favorite ergonomic setup item: <a href="https://amazon.com/dp/sample?tag=mycompany-20" target="_blank">Ergonomic Office Chair</a>.</p>
          <p>For high performance development work, check out the <a href="https://bestbuy.com/sample-laptop?aff=swapptech" target="_blank">Ultra Performance Workstation</a>.</p>
          <hr>
          <p>Thank you for reading our post!</p>
        `,
        excerpt: 'Discover our top handpicked tech accessories and products with exclusive affiliate deals.',
        published_at: new Date().toISOString(),
        feature_image: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80',
        visibility: 'public',
        tags: [{ name: 'Tech' }, { name: 'Reviews' }],
        authors: [{ name: 'Company Team' }]
      },
      {
        id: '2',
        title: 'Exclusive Member Vault: Insider Product Strategy',
        slug: 'insider-product-strategy',
        html: `
          <p>This is confidential internal strategy documentation for partner products and monetization.</p>
          <p>Affiliate link: <a href="https://partner.com/deal?ref=company">VIP Partner Link</a></p>
        `,
        excerpt: 'Confidential strategy post protected with AES encryption password.',
        published_at: new Date().toISOString(),
        feature_image: '',
        visibility: 'paid',
        password: 'secretpassword123',
        tags: [{ name: 'Strategy' }],
        authors: [{ name: 'Founder' }]
      }
    ];
  }
}

module.exports = GhostFetcher;
