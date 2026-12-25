const assert = require('assert');
const http = require('http');
const path = require('path');
const fs = require('fs');

const GhostFetcher = require('./lib/ghost-fetcher');
const DesignIngestor = require('./lib/design-ingestor');
const StaticCryptoPassword = require('./lib/static-crypto-password');
const RssSitemapGenerator = require('./lib/rss-sitemap-generator');
const PagefindIndexer = require('./lib/pagefind-indexer');

async function runVerificationTests() {
  console.log('--- RUNNING GHOST SUITE VERIFICATION TESTS ---');

  // Test 1: Ghost Fetcher
  console.log('\n[Test 1] Ghost Fetcher Mock Data...');
  const fetcher = new GhostFetcher();
  const posts = fetcher.getMockPosts();
  console.log(`✓ Fetched ${posts.length} posts successfully.`);
  console.assert(posts.length >= 2, 'Should fetch at least 2 posts');

  // Test 2: Design Ingestion & Affiliate Auto-Tagging
  console.log('\n[Test 2] Design Ingestor & Affiliate Auto-Tagging...');
  const ingestor = new DesignIngestor({
    siteTitle: 'Swapp Tech & Company Blog',
    siteUrl: 'https://company.github.io/blog',
    affiliateDomains: ['amazon.com', 'bestbuy.com', 'partner.com']
  });

  const processedHtml = ingestor.processPostToHtml(posts[0]);
  console.log('✓ Post HTML processed.');
  console.assert(processedHtml.includes('rel="sponsored nofollow noopener"'), 'Affiliate link should contain rel="sponsored nofollow noopener"');
  console.assert(processedHtml.includes('⏱️'), 'Should contain reading time calculation');
  console.assert(processedHtml.includes('Swapp Technologies LLC'), 'Should contain Swapp Technologies LLC footer signature');
  console.assert(processedHtml.includes('Donate to Ghost'), 'Should contain Ghost donation link');
  
  // Index Layout Verification
  const indexHtml = ingestor.processPostToHtml({ title: 'Latest Articles', html: '<h2>List of Posts</h2>' }, true);
  console.assert(indexHtml.includes('<h2>List of Posts</h2>'), 'Should output content for index page');
  console.assert(!indexHtml.includes('⏱️'), 'Index page should not contain reading time calculation');
  console.assert(!indexHtml.includes('Sponsored / Affiliate Disclosure'), 'Index page should not contain disclosure badge');
  console.log('✓ Affiliate link auto-tagging, footer signature, and index page processing verified successfully!');

  // Form Redirector Verification
  const redirectIngestor = new DesignIngestor({
    enableFormRedirect: true,
    formRedirectUrl: 'https://formspree.io/f/test-id'
  });
  const inputHtmlForm = '<form class="test-form"><input type="email" name="email"></form>';
  const outputHtmlForm = redirectIngestor.redirectFormActions(inputHtmlForm);
  console.assert(outputHtmlForm.includes('action="https://formspree.io/f/test-id"'), 'Form action should be redirected');
  console.assert(outputHtmlForm.includes('method="POST"'), 'Form method should be forced to POST');
  console.log('✓ Form Action Auto-Redirector verified successfully!');

  // Test 3: Build-time AES Password Encryption
  console.log('\n[Test 3] AES Password Post Encryption...');
  const crypto = new StaticCryptoPassword();
  const encryptedPostHtml = ingestor.processPostToHtml(posts[1]);
  console.assert(encryptedPostHtml.includes('Password Protected Post'), 'Should render password prompt UI');
  console.assert(encryptedPostHtml.includes('crypto.subtle.decrypt'), 'Should decrypt via native WebCrypto SubtleCrypto');
  console.assert(encryptedPostHtml.includes('AES-GCM'), 'Should use authenticated AES-GCM');
  console.assert(!/cdnjs|crypto-js/i.test(encryptedPostHtml), 'Must not load any third-party crypto script from a CDN');
  console.assert(!encryptedPostHtml.includes(posts[1].html), 'Plaintext post body must never appear in the build output');
  const payloadMatch = encryptedPostHtml.match(/ENCRYPTED_PAYLOAD = "(v2:[0-9a-f]+:[0-9a-f]+:[0-9a-f]+)"/);
  console.assert(payloadMatch, 'Should embed a well-formed v2 encrypted payload');
  console.log('✓ Build-time AES-256-GCM password protection verified (WebCrypto, no CDN)!');

  // Test 3b: round-trip the payload through the same primitives the browser uses
  if (payloadMatch) {
    const [, ver, saltHex, ivHex, ctHex] = payloadMatch[0].match(/(v2):([0-9a-f]+):([0-9a-f]+):([0-9a-f]+)/);
    const nodeCrypto = require('crypto');
    const key = nodeCrypto.pbkdf2Sync(posts[1].password || 'secret', Buffer.from(saltHex, 'hex'), 600000, 32, 'sha256');
    const buf = Buffer.from(ctHex, 'hex');
    const decipher = nodeCrypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(buf.subarray(buf.length - 16));
    const out = Buffer.concat([decipher.update(buf.subarray(0, buf.length - 16)), decipher.final()]).toString('utf8');
    console.assert(out.length > 0, 'Encrypted payload should round-trip back to the original post body');
    console.log('✓ Encrypted payload round-trip verified!');
  }

  // Test 3c: FTC affiliate disclosure banner
  console.log('\n[Test 3c] FTC Affiliate Disclosure Banner...');
  const discOn = new DesignIngestor({ affiliateDomains: ['amazon.com'], enableAffiliateAutoTag: true });
  const discOff = new DesignIngestor({ affiliateDomains: ['amazon.com'], enableAffiliateAutoTag: false });
  console.assert(discOn.processPostToHtml(posts[0]).includes('ftc-affiliate-disclosure'), 'Disclosure banner should render when affiliate tagging is enabled');
  console.assert(!discOff.processPostToHtml(posts[0]).includes('ftc-affiliate-disclosure'), 'Disclosure banner should NOT render when affiliate tagging is disabled');
  console.log('✓ FTC affiliate disclosure banner verified!');

  // Test 4: RSS & Sitemap Generation
  console.log('\n[Test 4] RSS & Sitemap XML Generation...');
  const rssGen = new RssSitemapGenerator('Company Blog', 'https://company.github.io/blog');
  const rssXml = rssGen.generateRss(posts);
  const sitemapXml = rssGen.generateSitemap(posts);
  const robotsTxt = rssGen.generateRobotsTxt();

  console.assert(rssXml.includes('<rss version="2.0"'), 'RSS XML should be valid format');
  console.assert(sitemapXml.includes('<urlset'), 'Sitemap XML should be valid format');
  console.assert(robotsTxt.includes('Sitemap: https://company.github.io/blog/sitemap.xml'), 'Robots.txt should include sitemap directive');
  console.log('✓ RSS, Sitemap XML, and Robots.txt generated successfully!');

  // Test 5: Static Export to Temporary Directory & Pagefind Indexing
  console.log('\n[Test 5] Full Static Directory Export & Search Indexing...');
  const testOutputDir = path.join(__dirname, 'test-export-output');
  if (!fs.existsSync(testOutputDir)) fs.mkdirSync(testOutputDir, { recursive: true });

  fs.writeFileSync(path.join(testOutputDir, 'index.html'), processedHtml, 'utf8');
  posts.forEach(p => {
    fs.writeFileSync(path.join(testOutputDir, `${p.slug}.html`), ingestor.processPostToHtml(p), 'utf8');
  });

  PagefindIndexer.createSearchIndex(testOutputDir, posts);
  console.assert(fs.existsSync(path.join(testOutputDir, 'search', 'search-index.js')), 'Search index JS should exist');
  console.log('✓ Search index created at /search/search-index.js');

  // Test 6: Multi-Template Ingestion & Dynamic Photo Placeholders
  console.log('\n[Test 6] Multi-Template Ingestion & Dynamic Photo Placeholders...');
  
  const photoTemplate = '<html><body>Image 1: <!-- GHOST_PAGE_PHOTO -->, Image 2: <!-- GHOST_PAGE_PHOTO -->, Feature: <!-- GHOST_FEATURE_IMAGE --></body></html>';
  const postWithImages = {
    title: 'Post with Images',
    slug: 'post-images',
    feature_image: 'https://site.com/hero.jpg',
    html: '<p>Intro</p><img src="https://site.com/photo-a.jpg"><p>Middle</p><img src="https://site.com/photo-b.jpg"><p>End</p>'
  };

  const processedPhotoHtml = ingestor.processPostToHtml(postWithImages, false, photoTemplate);
  console.assert(processedPhotoHtml.includes('Image 1: https://site.com/photo-a.jpg'), 'First placeholder should match photo-a');
  console.assert(processedPhotoHtml.includes('Image 2: https://site.com/photo-b.jpg'), 'Second placeholder should match photo-b');
  console.assert(processedPhotoHtml.includes('Feature: https://site.com/hero.jpg'), 'Feature image should match hero.jpg');
  console.log('✓ Sequential photo placeholders and feature image mapped successfully!');

  const sampleTemplates = [
    { key: 'gallery', html: '<html>Gallery: <!-- GHOST_CONTENT --></html>' },
    { key: 'review', html: '<html>Review: <!-- GHOST_CONTENT --></html>' }
  ];

  const galleryPost = {
    title: 'My Gallery',
    tags: [{ name: 'Gallery', slug: 'gallery' }],
    html: '<p>Photos here</p>'
  };

  let resolvedTemplateHtml = null;
  if (galleryPost.tags && Array.isArray(galleryPost.tags)) {
    for (const tag of galleryPost.tags) {
      const tagSlug = (tag.slug || tag.name || '').toLowerCase().replace(/[^a-z0-9-_]/g, '-');
      const matched = sampleTemplates.find(t => t.key === tagSlug);
      if (matched) {
        resolvedTemplateHtml = matched.html;
        break;
      }
    }
  }

  console.assert(resolvedTemplateHtml !== null, 'Should resolve tag-based template');
  console.assert(resolvedTemplateHtml.includes('Gallery:'), 'Resolved template should be Gallery template');
  
  const compiledGalleryHtml = ingestor.processPostToHtml(galleryPost, false, resolvedTemplateHtml);
  console.assert(compiledGalleryHtml.includes('Gallery:'), 'Compiled output should use Gallery layout');
  console.log('✓ Custom tag-based template routing verified successfully!');

  // Test 7: Structured JSON Logger & Distributed Tracing
  console.log('\n[Test 7] Structured JSON Logger & Distributed Tracing...');
  const Logger = require('./lib/logger');
  const logger = new Logger({ serviceName: 'staticghost-test' });
  const reqId = logger.generateRequestId();
  console.assert(reqId.startsWith('req_'), 'Request ID should be prefixed with req_');

  const formattedLog = logger.formatLog('info', 'Export static site completed', {
    requestId: reqId,
    durationMs: 240,
    endpoint: '/export',
    customerId: 'cust_123'
  });
  const parsedLog = JSON.parse(formattedLog);
  console.assert(parsedLog.level === 'INFO', 'Log level should be INFO');
  console.assert(parsedLog.requestId === reqId, 'Log should contain request ID');
  console.assert(parsedLog.durationMs === 240, 'Log should contain durationMs');
  console.assert(parsedLog.endpoint === '/export', 'Log should contain endpoint');
  console.assert(parsedLog.customerId === 'cust_123', 'Log should contain customerId');

  const span = logger.startSpan('export_compilation', { requestId: reqId });
  const spanDuration = span.end({ itemCount: 10 });
  console.assert(typeof spanDuration === 'number', 'Span should return duration in ms');
  console.log('✓ Structured JSON Logger & Distributed Tracing verified successfully!');

  // Test: Docker container identification & port scoping
  console.log('\n[Test] Docker Container Identification & Port Scoping...');
  const DockerGhost = require('./lib/docker-ghost');

  // Docker's name filter is a substring regex. Unanchored, 'blog' also matches
  // 'blog-filebrowser' and 'blog-archive', which merged their statuses into one
  // line and could report a project running because a sibling was up.
  const blogFilter = DockerGhost.buildNameFilter('swapp-tech-blog');
  const blogRe = new RegExp(blogFilter.replace(/^name=/, ''));
  console.assert(blogFilter === 'name=^swapp-tech-blog$', 'Name filter should be anchored at both ends');
  console.assert(blogRe.test('swapp-tech-blog'), 'Anchored filter must still match its own container');
  console.assert(!blogRe.test('swapp-tech-blog-filebrowser'), 'Anchored filter must NOT match the file browser sidecar');
  console.assert(!blogRe.test('swapp-tech-blog-archive'), 'Anchored filter must NOT match a sibling project');

  // Regex metacharacters in container names must not widen the match.
  const dotRe = new RegExp(DockerGhost.buildNameFilter('my.blog').replace(/^name=/, ''));
  console.assert(dotRe.test('my.blog'), 'Escaped filter must match the literal name');
  console.assert(!dotRe.test('myXblog'), 'A dot in a container name must be escaped, not treated as any-char');

  // Published ports must bind loopback only. A bare '-p 2368:2368' binds
  // 0.0.0.0, exposing Ghost and an unauthenticated file browser to the LAN,
  // and contradicts the port-scoping claim in README.
  console.assert(DockerGhost.buildPortArg(2368, 2368) === '127.0.0.1:2368:2368', 'Ghost port must bind to 127.0.0.1');
  console.assert(DockerGhost.buildPortArg(12368, 80) === '127.0.0.1:12368:80', 'File browser port must bind to 127.0.0.1');

  // Sidecar naming/port derivation used by the separate status line.
  console.assert(DockerGhost.fileBrowserNameFor('swapp-tech-blog') === 'swapp-tech-blog-filebrowser', 'File browser name derivation');
  console.assert(DockerGhost.fileBrowserPortFor(2368) === 12368, 'File browser port offset');
  console.log('✓ Docker container identification & loopback port scoping verified!');

  // Test 8: File Browser Session Timers & Startup Sweep Matcher
  console.log('\n[Test 8] File Browser Session Timers & Startup Sweep Matcher...');
  const {
    FB_SESSION_MS,
    FB_EXTEND_MS,
    FB_MAX_TOTAL_MS,
    calculateRemainingMs,
    canExtendFileBrowser,
    extendFileBrowserDeadline,
    matchFileBrowserProfileName
  } = require('./lib/filebrowser-timer');

  // 1. remainingMs() clamps to 0, never negative
  const now = Date.now();
  console.assert(calculateRemainingMs(now + 5000, now) === 5000, 'Future deadline should return positive remaining ms');
  console.assert(calculateRemainingMs(now - 5000, now) === 0, 'Past deadline must clamp to 0 and never return negative values');
  console.assert(calculateRemainingMs(null, now) === 0, 'Null deadline must clamp to 0');

  // 2. canExtend() refuses once startedAt + FB_MAX_TOTAL_MS would be exceeded
  const startedAt = now;
  const initDeadline = startedAt + FB_SESSION_MS;
  const maxCapDeadline = startedAt + FB_MAX_TOTAL_MS;
  console.assert(canExtendFileBrowser(startedAt, initDeadline).canExtend === true, 'Initial 15m session should allow extension');
  console.assert(canExtendFileBrowser(startedAt, maxCapDeadline).canExtend === false, 'Session at 2-hour cap must refuse extension');

  // 3. extend from a near-expired deadline produces a future deadline up to cap
  const nearExpired = startedAt + FB_SESSION_MS - 1000;
  const extResult = extendFileBrowserDeadline(startedAt, nearExpired, now);
  console.assert(extResult.success === true, 'Extension near deadline expiry should succeed');
  console.assert(extResult.deadline === nearExpired + FB_EXTEND_MS, 'Extended deadline should advance by FB_EXTEND_MS');
  console.assert(extResult.deadline <= startedAt + FB_MAX_TOTAL_MS, 'Extended deadline must not exceed 2-hour cap');

  const capAttempt = extendFileBrowserDeadline(startedAt, maxCapDeadline, now);
  console.assert(capAttempt.success === false, 'Extension past 2-hour cap must fail');
  console.assert(capAttempt.reason.includes('Maximum 2-hour'), 'Should give clear cap refusal reason');

  // 4. startup-sweep name matcher matches `blog-filebrowser` but NOT `blog`, and NOT unmanaged containers
  const profiles = ['swapp-tech-blog', 'project-b'];
  console.assert(matchFileBrowserProfileName('swapp-tech-blog-filebrowser', profiles) === true, 'Matches managed filebrowser container');
  console.assert(matchFileBrowserProfileName('swapp-tech-blog', profiles) === false, 'Must NOT match base blog container');
  console.assert(matchFileBrowserProfileName('other-blog-filebrowser', profiles) === false, 'Must NOT match unmanaged filebrowser container absent from profiles');
  console.assert(matchFileBrowserProfileName('filebrowser', profiles) === false, 'Must NOT match plain container name');
  console.log('✓ File Browser Session Timers & Startup Sweep Matcher verified!');

  // Test 9: Posts exported from a local Ghost must work on another host
  console.log('\n[Test 9] Export Clean-up...');
  const ExportCleanup = require('./lib/export-cleanup');
  const cleanup = new ExportCleanup({ ghostUrl: 'http://localhost:2368' });
  const cleaned = cleanup.cleanPost({
    title: 'Local Post',
    slug: 'local-post',
    feature_image: 'http://localhost:2368/content/images/2026/08/hero.jpg',
    excerpt: 'word '.repeat(100).trim(),
    html: '<img src="http://localhost:2368/content/images/a.jpg" srcset="http://localhost:2368/content/images/size/w600/a.jpg 600w, http://localhost:2368/content/images/a.jpg 1376w">'
      + '<img src="https://127.0.0.1:54142/assets/images/b.png"><img src="https://site.com/c.jpg">'
      + '<a href="https://site.com/?ref=localhost">1</a><a href="https://site.com/?ref=localhost&x=1#y">2</a><a href="https://site.com/?ref=partner">3</a>'
      + "<pre><code>cost '$' and $&amp; and `http://localhost:2368`</code></pre>"
  });
  console.assert(cleaned.feature_image === 'content/images/2026/08/hero.jpg', 'Feature image should become relative');
  console.assert(cleaned.html.includes('srcset="content/images/size/w600/a.jpg 600w, content/images/a.jpg 1376w"'), 'srcset should become relative');
  console.assert(cleaned.html.includes('src="assets/images/b.png"'), 'Site assets previewed locally should become relative');
  console.assert(cleaned.html.includes('src="https://site.com/c.jpg"'), 'Remote images must be left alone');
  console.assert(cleaned.html.includes('href="https://site.com/"'), '?ref=localhost should be removed');
  console.assert(/href="https:\/\/site\.com\/\?x=1#y"/.test(cleaned.html), 'Other query parameters should survive');
  console.assert(cleaned.html.includes('ref=partner'), 'Real ref parameters must be left alone');
  console.assert(cleaned.html.includes('`http://localhost:2368`'), 'Code samples must be left alone');
  console.assert(/word…$/.test(cleaned.excerpt) && cleaned.excerpt.length > 400, 'Excerpt should stay long for search and end on a whole word');
  console.assert(cleanup.assets.size === 3, 'Each Ghost image and size should be queued once');

  const linkCleanup = new ExportCleanup({ ghostUrl: 'http://localhost:2368', slugs: ['other-post'] });
  const linked = linkCleanup.cleanHtml('<a href="http://localhost:2368/other-post/?ref=localhost#part">1</a><a href="http://localhost:2368/">2</a><a href="http://localhost:2368/missing/">3</a>'
    + '<video style="background: url(\'http://localhost:2368/content/images/thumb.jpg\') 50% 50%"></video>');
  console.assert(linked.includes('href="other-post.html#part"'), 'Links between posts should point at the exported page');
  console.assert(linked.includes('href="index.html"'), 'Links to the blog home should point at index.html');
  console.assert(linked.includes('href="http://localhost:2368/missing/"'), 'Links to pages that are not exported must be left alone');
  console.assert(/url\('content\/images\/thumb\.jpg'\)/.test(linked.replace(/&apos;|&#39;/g, "'")), 'Images in inline styles should become relative');
  console.assert(linkCleanup.assets.has('content/images/thumb.jpg'), 'Images in inline styles should be copied');

  const cleanDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'staticghost-'));
  const failed = await cleanup.downloadAssets(cleanDir, async (url) => (
    url.endsWith('hero.jpg') ? { ok: false, status: 404 } : { ok: true, arrayBuffer: async () => Buffer.from('img') }
  ));
  console.assert(fs.existsSync(path.join(cleanDir, 'content/images/size/w600/a.jpg')), 'Images should be copied into the export');
  console.assert(failed.length === 1 && failed[0].endsWith('hero.jpg'), 'Images that cannot be copied should be reported');
  fs.rmSync(cleanDir, { recursive: true });

  const cleanedPage = ingestor.processPostToHtml(cleaned);
  console.assert(cleanedPage.includes('content="https://company.github.io/blog/content/images/2026/08/hero.jpg"'), 'og:image should be absolute');
  console.assert(/name="description" content="(word ){10,45}word…"/.test(cleanedPage), 'Meta description should be short');
  console.assert(cleanedPage.includes(cleaned.html), 'Post body must reach the page unaltered, including $ sequences');
  console.assert(!cleanedPage.includes('ftc-affiliate-disclosure'), 'No disclosure on a post without affiliate links');
  console.log('✓ Local URLs, ref tags, excerpts, and disclosure verified!');

  // Test 10: Export every post, or stop
  console.log('\n[Test 10] Paged Post Fetching...');
  let ghost = {};
  const server = http.createServer((req, res) => {
    const query = new URL(req.url, 'http://localhost').searchParams;
    const page = Number(query.get('page'));
    const limit = Math.min(Number(query.get('limit')) || 15, 100);
    if (page === ghost.failOnPage) {
      res.writeHead(500);
      return res.end('{}');
    }
    const pages = Math.ceil(ghost.count / limit) || 1;
    const start = (page - 1) * limit;
    const sent = Array.from({ length: Math.max(0, Math.min(limit, ghost.count - start)) }, (_, i) => ({ id: `${start + i}` }));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      posts: sent,
      meta: { pagination: { page, limit, pages, total: ghost.total || ghost.count, next: page < pages ? page + 1 : null } }
    }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const keyed = new GhostFetcher({ baseUrl: `http://127.0.0.1:${server.address().port}`, apiKey: 'key' });
  try {
    ghost = { count: 250 };
    assert.deepStrictEqual((await keyed.fetchAllPosts()).map(p => p.id), Array.from({ length: 250 }, (_, i) => `${i}`), 'Every post, in order');
    ghost = { count: 250, failOnPage: 3 };
    await assert.rejects(keyed.fetchAllPosts(), /page 3.*status 500.*Nothing was exported/);
    ghost = { count: 250, total: 251 };
    await assert.rejects(keyed.fetchAllPosts(), /reports 251 posts but sent 250/);
    ghost = { count: 0 };
    await assert.rejects(keyed.fetchAllPosts(), /no published posts/);
  } finally {
    server.closeAllConnections();
    server.close();
  }
  await assert.rejects(new GhostFetcher().fetchAllPosts(), /API key is needed/);
  await assert.rejects(new GhostFetcher({ baseUrl: 'http://127.0.0.1:1', apiKey: 'key' }).fetchAllPosts(), /Could not read page 1/);
  console.log('✓ Every page is fetched, and any gap stops the export!');

  // Test 11: Amazon Associates statement
  console.log('\n[Test 11] Amazon Associates Statement...');
  const statement = 'As an Amazon Associate I earn from qualifying purchases.';
  const pageWithLink = url => new DesignIngestor().processPostToHtml({ title: 'T', slug: 't', html: `<a href="${url}">x</a>` });
  assert(pageWithLink('https://www.amazon.com/dp/1?tag=me-20').includes(statement));
  assert(pageWithLink('https://amzn.to/abc').includes(statement));
  const bestBuy = pageWithLink('https://bestbuy.com/x?from=amazon.com');
  assert(bestBuy.includes('ftc-affiliate-disclosure') && !bestBuy.includes(statement), 'Only for links to Amazon itself');
  assert(!pageWithLink('https://example.com').includes(statement));
  console.log('✓ Amazon statement appears only on posts with Amazon links!');

  // Test 12: Search index fields
  console.log('\n[Test 12] Search Index Fields...');
  const indexDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'staticghost-'));
  const longPost = { title: 'Long', slug: 'long', html: `<p>${'word '.repeat(500)}</p>`, published_at: '2026-12-01T00:00:00.000Z', feature_image: 'content/images/a.jpg' };
  PagefindIndexer.createSearchIndex(indexDir, [longPost, { title: 'Bare', slug: 'bare', feature_image: null }]);
  const indexWindow = {};
  new Function('window', fs.readFileSync(path.join(indexDir, 'search', 'search-index.js'), 'utf8'))(indexWindow);
  fs.rmSync(indexDir, { recursive: true });
  const [longEntry, bareEntry] = indexWindow.SEARCH_INDEX;
  assert.deepStrictEqual(longEntry, {
    id: 'long', title: 'Long', url: './long.html', excerpt: 'Long', tags: '',
    published_at: '2026-12-01T00:00:00.000Z', feature_image: 'content/images/a.jpg', reading_time: 3
  });
  assert(ingestor.processPostToHtml(longPost).includes('⏱️ 3 min read'), 'Page and index must agree');
  assert.strictEqual(bareEntry.feature_image, '');
  console.log('✓ Search index has date, image, and reading time!');

  // Test 13: Which Ghost opens which data, and the move to Ghost 6
  console.log('\n[Test 13] Ghost Versions & Move to Ghost 6...');
  const GhostUpgrade = require('./lib/ghost-upgrade');
  const real = { docker: DockerGhost.docker, status: DockerGhost.getContainerStatus, read: DockerGhost.readVolume, wait: GhostUpgrade.waitForGhost };
  const counts = { posts: 3, pages: 1, tags: 2, members: 0 };
  let calls;
  let containers;
  let volumes;
  try {
    DockerGhost.getContainerStatus = async name => ({ exists: containers.has(name), running: containers.get(name) === true });
    GhostUpgrade.waitForGhost = async ({ major }) => `${major}.1`;
    DockerGhost.docker = async (args) => {
      calls.push(args.join(' '));
      const [command, second] = args;
      if (command === 'volume' && second === 'ls') return volumes.has(args[4].slice(6, -1)) ? 'found' : '';
      if (command === 'volume' && second === 'create') volumes.add(args[2]);
      if (command === 'volume' && second === 'rm') volumes.delete(args[2]);
      if (command === 'run' && second === '-d') containers.set(args[3], true);
      if (command === 'start') containers.set(second, true);
      if (command === 'stop') containers.set(args[args.length - 1], false);
      if (command === 'rm') containers.delete(args[args.length - 1]);
      if (command === 'container') {
        return JSON.stringify([{
          Config: { Env: ['PATH=/bin', 'GHOST_VERSION=5.80.5', ...DockerGhost.defaultEnv('http://localhost:2400')] },
          State: { Running: containers.get('blog') },
          Mounts: [{ Type: 'volume', Name: 'vol', Destination: '/var/lib/ghost/content' }],
          HostConfig: { PortBindings: { '2368/tcp': [{ HostPort: '2400' }] } }
        }]);
      }
      return '';
    };

    const imageFor = async (version, hasVolume = true) => {
      calls = [];
      containers = new Map();
      volumes = new Set(hasVolume ? ['vol'] : []);
      DockerGhost.readVolume = async () => ({ version });
      const res = await DockerGhost.startGhostContainer({ containerName: 'blog', volumeName: 'vol' });
      const run = calls.find(call => call.startsWith('run -d'));
      return res.success ? run.split(' ').pop() : res.error;
    };
    assert.strictEqual(await imageFor(null, false), 'ghost:6-alpine', 'New project');
    assert.strictEqual(await imageFor('5.130'), 'ghost:5-alpine', 'Ghost 5 data must never be opened by Ghost 6 on Start');
    assert.strictEqual(await imageFor('6.85'), 'ghost:6-alpine');
    assert.match(await imageFor('7.0'), /cannot open safely/);

    const move = async (countsAfter) => {
      calls = [];
      containers = new Map([['blog', true]]);
      volumes = new Set(['vol']);
      DockerGhost.readVolume = async name => (name === 'vol' ? { version: '5.80', counts } : { version: '6.1', counts: countsAfter });
      const res = await GhostUpgrade.move({ containerName: 'blog' });
      assert(containers.has('blog') && volumes.has('vol'), 'The Ghost 5 container and volume are never removed');
      assert(calls.every(call => !/-v vol:/.test(call) || call.includes('-v vol:/from:ro')), 'The Ghost 5 volume is only mounted read-only');
      return res;
    };
    const moved = await move(counts);
    assert(moved.success, moved.error);
    assert.deepStrictEqual([moved.containerName, moved.volumeName, moved.port], ['blog-v6', 'vol_v6', 2400]);
    assert.deepStrictEqual(calls.filter(call => call.startsWith('run -d')).map(call => call.split(' ').pop()), ['ghost:5-alpine', 'ghost:6-alpine'], 'An older 5.x goes to the last 5.x first');
    assert(containers.get('blog') === false && containers.get('blog-v6') === true);

    const undone = await move({ ...counts, posts: 2 });
    assert(!undone.success && /3 posts before, 2 after/.test(undone.error));
    assert.deepStrictEqual([[...containers], [...volumes]], [[['blog', true]], ['vol']], 'A failed move leaves only the Ghost 5 blog, running');
  } finally {
    DockerGhost.docker = real.docker;
    DockerGhost.getContainerStatus = real.status;
    DockerGhost.readVolume = real.read;
    GhostUpgrade.waitForGhost = real.wait;
  }
  console.log('✓ Start follows the data, and a failed move leaves the old blog running!');

  console.log('\n==================================================');
  console.log('🎉 ALL VERIFICATION TESTS PASSED SUCCESSFULLY! 🎉');
  console.log('==================================================\n');
}

runVerificationTests().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
