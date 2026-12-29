import test from 'node:test';
import assert from 'node:assert/strict';
import {seoToolBySlug, seoTools} from '../lib/seo-catalog.ts';
import {publicAddress, publicUrl} from '../lib/seo-http.ts';
import {runLocal} from '../lib/seo-local.ts';
import {inspectPage, pageAnalysis} from '../lib/seo-page.ts';
import {coreVitals, speedTest} from '../lib/seo-providers.ts';
import {checkBacklinks} from '../lib/seo-backlinks.ts';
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
    assert.ok(item.fields.every(field => !/api key|token/i.test(field.label)), item.slug);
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


test('rank tools use supplied organic positions and keep a missing rank distinct from position zero', () => {
  const fixture = ['readers guide', 'example.com', 'IN', '1 https://other.example/\n3 https://blog.example.com/post\nhttps://example.com/'];
  const snapshot = runLocal(tool('keyword-position-tracker'), fixture);
  assert.equal(snapshot.rank, 3);
  assert.match(snapshot.text, /4\. https:\/\/example.com\//);
  const absent = runLocal(tool('serp-rank-checker'), [...fixture.slice(0,3), 'https://notexample.com/']);
  assert.equal(absent.rank, null);
  assert.throws(() => runLocal(tool('serp-rank-checker'), [...fixture.slice(0,3), '3 https://example.com/\n1 https://other.example/']), /increasing order/);
});

test('backlink checks verify supplied pages and group domains, anchor text and link attributes', async () => {
  const target = 'https://example.com/guide';
  const sources = 'https://a.wikipedia.org/ref\nhttps://b.wikipedia.org/other\nhttps://example.com/self\nhttps://example.net/error';
  const load = async (url: string) => {
    const host = new URL(url).hostname;
    if (host === 'example.net') throw Error('unavailable');
    const rel = host === 'a.wikipedia.org' ? ' rel="nofollow"' : '';
    const parsed = inspectPage('<a' + rel + ' href="' + target + '#intro">A great guide</a><a href="https://example.com/other">Other</a>', {url});
    return {url, status: 200, links: parsed.links};
  };
  const backlinks = await checkBacklinks('backlink-checker', target, sources, load);
  assert.match(backlinks.text, /External source pages verified: 2\/4/);
  assert.match(backlinks.text, /Unique backlink records: 2/);
  assert.doesNotMatch(backlinks.text, /\/other \| Other/);
  const referring = await checkBacklinks('referring-domain-checker', target, sources, load);
  assert.match(referring.text, /wikipedia.org \| 2 linking page/);
  const anchor = await checkBacklinks('anchor-text-analyzer', target, sources, load);
  assert.match(anchor.text, /2 \| A great guide/);
  const authority = await checkBacklinks('page-authority-checker', target, sources, load);
  assert.match(authority.text, /Sample backlink score: 17\/100/);
});

test('keyless PageSpeed and manual vitals preserve measurement sources and missing field values', async t => {
  const calls: URL[] = [];
  t.mock.method(globalThis, 'fetch', async (request: URL | string) => {
    calls.push(new URL(request));
    return Response.json({
      lighthouseResult: {categories: {performance: {score: 0.91}}},
      originLoadingExperience: {id: 'https://example.com', metrics: {
        LARGEST_CONTENTFUL_PAINT_MS: {percentile: 2470},
        CUMULATIVE_LAYOUT_SHIFT_SCORE: {percentile: 9}
      }}
    });
  });
  assert.match((await speedTest('https://example.com/page', 'mobile')).text, /Performance score: 91\/100/);
  const vitals = await coreVitals('https://example.com/page','mobile',['','','']);
  assert.match(vitals.text, /origin field data/);
  assert.match(vitals.text, /INP: unavailable/);
  assert.match(vitals.text, /CLS: 0.09 \| Good/);
  assert.match(vitals.text, /Insufficient data/);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(url => !url.searchParams.has('key')));
  const manual = await coreVitals('https://example.com/page','mobile',['2000','180','0.08']);
  assert.match(manual.text, /supplied p75/);
  assert.match(manual.text, /Meets all three good thresholds/);
  assert.equal(calls.length, 2);
});
