import test from 'node:test';
import assert from 'node:assert/strict';
import {seoToolBySlug, seoTools} from '../lib/seo-catalog.ts';
import {publicAddress, publicUrl} from '../lib/seo-http.ts';
import {runLocal} from '../lib/seo-local.ts';
import {inspectPage, pageAnalysis} from '../lib/seo-page.ts';
import {coreVitals, mozLookup, searchRank} from '../lib/seo-providers.ts';
import {runRemote} from '../lib/seo-server.ts';
import {robots} from '../lib/seo-shared.ts';

const tool = (slug: string) => seoToolBySlug[slug]!;
const local = (slug: string, fields: string[]) => runLocal(tool(slug), fields).text;

test('the requested additions register distinct tool pages and support existing search aliases', () => {
  assert.equal(seoTools.length, 83);
  assert.equal(new Set(seoTools.map(item => item.slug)).size, seoTools.length);
  assert.deepEqual(tool('local-business-schema-generator').aliases, ['Local Schema Generator']);
  for (const item of seoTools) {
    assert.ok(item.fields.length > 0, item.slug);
    assert.ok(item.action, item.slug);
  }
});

test('sitemap, robots and hreflang generate escaped markup and apply crawler precedence', () => {
  assert.match(local('xml-sitemap-generator', ['https://example.com/?q=hi&lang=en']), /q=hi&amp;lang=en/);
  assert.throws(() => local('xml-sitemap-generator', ['https://example.com/\nhttps://other.example/']), /one origin/);
  const rules = 'User-agent: *\nDisallow: /\nUser-agent: Googlebot\nDisallow: /*/draft$\nAllow: /public/draft$\n';
  assert.equal(robots(rules, new URL('https://example.com/posts/draft')).allowed, false);
  assert.equal(robots(rules, new URL('https://example.com/public/draft')).allowed, true);
  assert.equal(robots(rules, new URL('https://example.com/posts/draft?release=1')).allowed, true);
  assert.equal(robots(rules, new URL('https://example.com/posts/draft'), 'Bingbot').allowed, false);
  assert.equal(robots('User-agent: *\nDisallow: /%7Earchive', new URL('https://example.com/~archive')).allowed, false);
  assert.match(local('hreflang-tag-generator', ['en-IN https://example.com/in']), /hreflang="en-IN"/);
  assert.throws(() => local('hreflang-tag-generator', ['en-IN https://example.com/in\nEN-in https://example.com/']), /unique/);
});

test('page extractors resolve links against the document base and find head and accessibility signals', () => {
  const markup = '<html><head><title>Example title</title><meta name="description" content="Summary"><base href="/docs/">' +
    '<link rel="canonical" href="current"><meta property="og:image" content="card.png"></head><body>' +
    '<h1>Services</h1><h3>Example</h3><img src="photo.jpg"><img src="decoration.png" alt=""><a href="help">Help</a>' +
    '<a href="https://other.example/page" rel="nofollow">Other</a><script>secretScript()</script></body></html>';
  const page = inspectPage(markup, {url:'https://example.com/current'});
  assert.deepEqual(page.titleTags, ['Example title']);
  assert.equal(page.canonicals[0].absolute, 'https://example.com/docs/current');
  assert.match(pageAnalysis('heading-tag-checker', page).text, /skipped heading level/);
  assert.match(pageAnalysis('image-alt-text-checker', page).text, /Missing alt: 1/);
  assert.match(pageAnalysis('internal-link-analyzer', page).text, /https:\/\/example.com\/docs\/help/);
  assert.match(pageAnalysis('outbound-link-checker', page).text, /nofollow/);
  assert.equal(pageAnalysis('open-graph-preview', page).preview?.image, 'https://example.com/docs/card.png');
  assert.doesNotMatch(page.content, /secretScript/);
});

test('content, social and schema outputs operate on provided text without inserting unsafe markup', () => {
  const schema = local('article-schema-generator', ['A </script> title', 'Author', 'https://example.com/article', 'https://example.com/image.png', '2026-12-01']);
  assert.doesNotMatch(schema, /<\/script>/);
  assert.equal(JSON.parse(schema).headline, 'A </script> title');
  assert.match(local('json-ld-validator', [schema]), /No structural issues/);
  assert.match(local('json-ld-validator', ['{"@context":"https://schema.org","@type":false}']), /must contain strings/);
  assert.match(local('text-comparison-tool', ['same\nold', 'same\nnew']), /- old\n\+ new/);
  assert.match(local('plagiarism-checker', ['Exactly the same source text here', 'Exactly the same source text here']), /100.0%/);
  assert.match(local('social-media-character-counter', ['X post', ' x😀 ']), /4 \/ 280/);
  assert.match(local('google-review-link-generator', ['ChIJabc_def']), /placeid=ChIJabc_def/);
  assert.match(local('open-graph-generator', ['Title', '<Description>', 'https://example.com/', '', '', 'website', '']), /&lt;Description&gt;/);
});

test('public URL helper restricts server-side requests to public web addresses', () => {
  assert.equal(publicAddress('8.8.8.8'), true);
  assert.equal(publicAddress('2606:4700:4700::1111'), true);
  for (const address of ['127.0.0.1','10.0.0.1','169.254.1.1','100.64.1.1','192.0.0.8','::1','::ffff:127.0.0.1','fc00::1']) {
    assert.equal(publicAddress(address), false, address);
  }
  for (const value of ['http://127.0.0.1/','http://localhost/','http://test.local/','https://example.com:8443/','ftp://example.com/']) {
    assert.throws(() => publicUrl(value), value);
  }
});

test('the three minifiers process source without evaluating JavaScript', async () => {
  const html = await runRemote(tool('html-minifier'), ['<p>Hello  world</p><!-- comment -->']);
  const css = await runRemote(tool('css-minifier'), ['.test { margin: 0px 0px 0px 0px; }']);
  const js = await runRemote(tool('javascript-minifier'), ['throw new Error("not evaluated");']);
  assert.equal(html.text, '<p>Hello world</p>');
  assert.equal(css.text, '.test{margin:0}');
  assert.match(js.text, /not evaluated/);
});

test('provider integrations request real metrics and preserve absent values', async t => {
  const calls: {url: URL; init?: RequestInit}[] = [];
  t.mock.method(globalThis, 'fetch', async (request: URL | string, init?: RequestInit) => {
    const url = new URL(request);
    calls.push({url, init});
    if (url.hostname === 'lsapi.seomoz.com') return Response.json({results:[{domain_authority:42}]});
    if (url.hostname === 'serpapi.com') return Response.json({organic_results:[{position:3, link:'https://blog.example.com/post'}]});
    if (init?.body && JSON.parse(String(init.body)).url) return new Response(null, {status:404});
    return Response.json({record:{metrics:{largest_contentful_paint:{percentiles:{p75:2470}},cumulative_layout_shift:{percentiles:{p75:'0.09'}}}}});
  });
  assert.match((await mozLookup('domain-authority-checker','https://www.example.com/path','fixture-key')).text, /42\/100/);
  assert.equal(calls[0].url.pathname, '/v2/url_metrics');
  assert.equal(new Headers(calls[0].init?.headers).get('x-moz-token'), 'fixture-key');
  assert.equal((await searchRank('test query','example.com','IN','fixture-key')).rank, 3);
  const vitals = await coreVitals('https://example.com/page','mobile','fixture-key');
  assert.match(vitals.text, /origin field data/);
  assert.match(vitals.text, /INP: unavailable/);
  assert.match(vitals.text, /Insufficient data/);
});
