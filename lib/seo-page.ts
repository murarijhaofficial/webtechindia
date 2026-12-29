import {parse, type DefaultTreeAdapterTypes as Tree} from 'parse5';
import {codepoints, httpUrl, readability, result, words, type SeoResult} from './seo-shared.ts';

type Element = Tree.Element;
type Link = {url: string; text: string; rel: string; internal: boolean | null};
export type PageOptions = {url?: string; status?: number; headers?: Record<string, string | string[] | undefined>; keyword?: string};
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
const attr = (node: Element, key: string) => node.attrs.find(item => item.name === key)?.value;
const hidden = new Set(['script','style','template','noscript','svg','iframe']);
const tokens = (value: string) => value.toLowerCase().split(/\s+/);

function walk(node: Tree.Node, visitor: (node: Element) => void) {
  const pending = [node];
  while (pending.length) {
    const current = pending.pop()!;
    if ('tagName' in current) visitor(current);
    if ('childNodes' in current) {
      for (let index = current.childNodes.length - 1; index >= 0; index--) pending.push(current.childNodes[index]);
    }
  }
}

function textOf(node: Tree.Node) {
  const output: string[] = [];
  const pending = [node];
  while (pending.length) {
    const current = pending.pop()!;
    if ('value' in current) output.push(current.value);
    if ('tagName' in current) {
      if (hidden.has(current.tagName) || attr(current, 'hidden') !== undefined || attr(current, 'aria-hidden') === 'true') continue;
      if (['article','section','p','li','br','tr','div','h1','h2','h3','h4','h5','h6'].includes(current.tagName)) output.push(' ');
    }
    if ('childNodes' in current) {
      for (let index = current.childNodes.length - 1; index >= 0; index--) pending.push(current.childNodes[index]);
    }
  }
  return clean(output.join(''));
}

function resolved(value: string, base?: string) {
  try { return value.trim() ? httpUrl(value, base).href : undefined; }
  catch { return undefined; }
}

function header(options: PageOptions, name: string) {
  const value = options.headers?.[name];
  return Array.isArray(value) ? value.join(', ') : value ?? '';
}

export function inspectPage(source: string, options: PageOptions = {}) {
  const document = parse(source);
  const byTag = new Map<string, Element[]>();
  walk(document, node => {
    if (!byTag.has(node.tagName)) byTag.set(node.tagName, []);
    byTag.get(node.tagName)!.push(node);
  });
  const all = (tag: string) => byTag.get(tag) ?? [];
  const head = all('head')[0];
  const headTags: Element[] = [];
  walk(head, node => { if (node !== head) headTags.push(node); });
  const metadata = headTags.filter(node => node.tagName === 'meta').map(node => ({
    key: (attr(node, 'name') ?? attr(node, 'property') ?? attr(node, 'http-equiv') ?? (attr(node, 'charset') ? 'charset' : '')).toLowerCase(),
    value: clean(attr(node, 'content') ?? attr(node, 'charset') ?? '')
  })).filter(item => item.key);
  const metas = (name: string) => metadata.filter(item => item.key === name).map(item => item.value);
  const titleTags = headTags.filter(node => node.tagName === 'title').map(textOf);
  const descriptions = metas('description');
  const baseNode = headTags.find(node => node.tagName === 'base' && attr(node, 'href') !== undefined);
  const base = (baseNode && resolved(attr(baseNode, 'href') ?? '', options.url)) || options.url;
  const internalHost = options.url ? httpUrl(options.url).hostname : null;
  const canonicals = [
    ...headTags.filter(node => node.tagName === 'link' && tokens(attr(node, 'rel') ?? '').includes('canonical'))
      .map(node => ({source: 'HTML', target: attr(node, 'href') ?? ''})),
    ...Array.from(header(options, 'link').matchAll(/<([^>]+)>\s*((?:;[^<,]*)?)/g))
      .filter(match => /;\s*rel\s*=\s*(?:"[^"]*\bcanonical\b[^"]*"|canonical\b)/i.test(match[2]))
      .map(match => ({source: 'HTTP Link', target: match[1]}))
  ].map(item => ({...item, absolute: resolved(item.target, item.source === 'HTTP Link' ? options.url : base)}));
  const headings: {level: number; text: string}[] = [];
  walk(all('body')[0], node => {
    if (/^h[1-6]$/.test(node.tagName)) headings.push({level: Number(node.tagName[1]), text: textOf(node)});
  });
  const images = all('img').map(node => ({source: attr(node, 'src') ?? attr(node, 'data-src') ?? '(no src)', alt: attr(node, 'alt')}));
  const links: Link[] = all('a').flatMap(node => {
    const href = attr(node, 'href')?.trim();
    if (!href || href.startsWith('#') || /^(?:[a-z][a-z\d+.-]*:)/i.test(href) && !/^https?:/i.test(href)) return [];
    const absolute = resolved(href, base);
    if (!absolute && (/^https?:/i.test(href) || base)) return [];
    return [{url: absolute ?? href, text: textOf(node) || allImageAlt(node), rel: attr(node, 'rel') ?? '', internal: absolute && internalHost ? new URL(absolute).hostname === internalHost : null}];
  });
  const structured = all('script').filter(node => attr(node, 'type')?.toLowerCase() === 'application/ld+json');
  const schemaTypes = [...new Set(structured.flatMap(node => Array.from(rawScript(node).matchAll(/"@type"\s*:\s*"([^"]+)"/g), match => match[1])))];
  const main = all('main')[0] ?? all('article')[0] ?? all('body')[0];
  const content = textOf(main);
  return {titleTags, descriptions, metadata, metas, canonicals, headings, images, links, structured, schemaTypes, content, all, base, options};
}

function rawScript(node: Element) {
  return node.childNodes.map(item => 'value' in item ? item.value : '').join('');
}

function allImageAlt(node: Element) {
  const output: string[] = [];
  walk(node, child => {
    if (child.tagName === 'img' && attr(child, 'alt')) output.push(attr(child, 'alt')!);
  });
  return output.join(' ');
}

type Page = ReturnType<typeof inspectPage>;

export function pageScore(page: Page) {
  const title = page.titleTags[0] ?? '';
  const description = page.descriptions[0] ?? '';
  const checks: [boolean, string][] = [
    [page.titleTags.length === 1 && !!title, 'One nonempty title'],
    [codepoints(title) >= 20 && codepoints(title) <= 65, 'Title between 20 and 65 characters'],
    [page.descriptions.length === 1 && !!description, 'One nonempty description'],
    [codepoints(description) >= 70 && codepoints(description) <= 165, 'Description between 70 and 165 characters'],
    [page.headings.filter(heading => heading.level === 1 && heading.text).length === 1, 'One nonempty H1'],
    [page.canonicals.length === 1 && !!page.canonicals[0].absolute, 'One resolvable canonical'],
    [page.images.every(image => image.alt !== undefined), 'Every image has an alt attribute'],
    [page.metas('viewport').some(content => /width\s*=\s*device-width/i.test(content)), 'Responsive viewport declared'],
    [words(page.content).length >= 100, 'At least 100 text words'],
    [!!(page.metas('og:title')[0] && page.metas('og:description')[0]), 'Open Graph title and description']
  ];
  return {score: checks.filter(([pass]) => pass).length * 10, checks};
}

function labeledScore(page: Page) {
  const {checks, score} = pageScore(page);
  return ['On-page score: ' + score + '/100', 'Each passed check contributes 10 points.', ...checks.map(([pass, label]) => (pass ? 'Pass | ' : 'Review | ') + label)];
}

const linkList = (links: Link[]) => [links.length + ' link(s)', ...links.slice(0, 300).map(link =>
  link.url + ' | ' + (link.text || '(empty anchor)') + (link.rel ? ' | rel=' + link.rel : ''))].join('\n');

function lengthReport(values: string[], label: string, low: number, high: number) {
  return [
    label + ' tags: ' + values.length,
    ...values.map(value => label + ': ' + (value || '(empty)') + ' | ' + codepoints(value) + ' characters'),
    'Suggested editorial range: ' + low + '–' + high + ' characters. Search snippets depend on display width and query.'
  ].join('\n');
}

export function pageAnalysis(slug: string, page: Page): SeoResult {
  const {titleTags, descriptions, metas, metadata, headings, images, links, canonicals, schemaTypes, options, content, all, base} = page;
  const location = options.keyword?.trim() ?? '';
  switch (slug) {
    case 'meta-tag-analyzer': {
      const counts = metadata.reduce((map, item) => map.set(item.key, (map.get(item.key) ?? 0) + 1), new Map<string, number>());
      return result([lengthReport(titleTags, 'Title', 20, 65), lengthReport(descriptions, 'Description', 70, 165),
        '', ...metadata.map(item => item.key + ' = ' + (item.value || '(empty)')),
        '', 'Repeated metadata keys: ' + ([...counts].filter(([, count]) => count > 1).map(([name, count]) => name + ' (' + count + ')').join(', ') || 'none')].join('\n'));
    }
    case 'title-tag-checker': return result(lengthReport(titleTags, 'Title', 20, 65));
    case 'meta-description-checker': return result(lengthReport(descriptions, 'Description', 70, 165));
    case 'heading-tag-checker':
      return result(['H1 tags: ' + headings.filter(heading => heading.level === 1).length, ...headings.slice(0, 300).map((heading, index) => {
        const previous = index ? headings[index - 1].level : 0;
        return 'H' + heading.level + ' | ' + (heading.text || '(empty)') + (heading.level > previous + 1 ? ' | skipped heading level' : '');
      }), ...(headings.length > 300 ? ['Showing the first 300 headings.'] : [])].join('\n'));
    case 'image-alt-text-checker':
      return result(['Images: ' + images.length, 'Missing alt: ' + images.filter(image => image.alt === undefined).length,
        'Blank alt: ' + images.filter(image => image.alt !== undefined && !image.alt.trim()).length,
        'Empty alt may be appropriate for decorative images.', ...images.slice(0, 300).map(image => image.source + ' | ' + (image.alt === undefined ? 'Missing' : image.alt.trim() || 'Blank'))].join('\n'));
    case 'seo-content-analyzer': {
      const wordTokens = words(content);
      const term = words(location);
      const normalized = ' ' + wordTokens.join(' ') + ' ';
      const needle = ' ' + term.join(' ') + ' ';
      let frequency = 0;
      if (term.length) for (let cursor = 0; (cursor = normalized.indexOf(needle, cursor)) !== -1; cursor += needle.length - 1) frequency++;
      return result([readability(content), 'Headings: ' + headings.length, 'Links: ' + links.length,
        ...(term.length ? ['Target phrase occurrences: ' + frequency, 'Share of words in target phrase: ' + (wordTokens.length ? (frequency * term.length * 100 / wordTokens.length).toFixed(2) : 0) + '%'] : [])].join('\n'));
    }
    case 'internal-link-analyzer':
    case 'outbound-link-checker':
      if (!options.url) throw Error('Enter the page URL so link destinations can be classified.');
      return result(linkList(links.filter(link => link.internal === (slug === 'internal-link-analyzer'))));
    case 'link-extractor': return result(linkList(links));
    case 'on-page-seo-score-checker': return result(labeledScore(page).join('\n'));
    case 'canonical-tag-checker':
      return result([canonicals.length + ' canonical declaration(s)', ...canonicals.map(item =>
        item.source + ' | ' + (item.target || '(empty href)') + ' | ' + (item.absolute ?? 'unresolved'),
      ), ...(new Set(canonicals.map(item => item.absolute).filter(Boolean)).size > 1 ? ['Conflicting canonical targets.'] : [])].join('\n'));
    case 'mobile-friendly-layout-checker': {
      const viewport = metas('viewport');
      const widths = ['img','iframe','table','div','video','main','section'].flatMap(all).filter(node =>
        Number((attr(node, 'width') ?? '').replace(/px$/i, '')) > 480 ||
        /(?:^|;)\s*(?:min-)?width\s*:\s*(?:4[89]\d|[5-9]\d\d|\d{4,})px/i.test(attr(node,'style') ?? ''));
      return result(['Viewport tags: ' + (viewport.join(' | ') || 'none'), 'Uses device-width: ' + (viewport.some(item => /width\s*=\s*device-width/i.test(item)) ? 'yes' : 'no'),
        'Zoom restrictions: ' + (viewport.some(item => /user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*1(?:[.,\s]|$)/i.test(item)) ? 'present' : 'none detected'),
        'Wide elements in markup: ' + widths.length, ...widths.slice(0, 10).map(node => '<' + node.tagName + '> | ' + (attr(node,'width') ?? attr(node,'style'))),
        'Static markup checks. External CSS and rendered layout can change these results.'].join('\n'));
    }
    case 'location-page-seo-checker': {
      const matches = (value: string) => value.toLowerCase().includes(location.toLowerCase());
      return result(['Location: ' + location, 'In title: ' + (titleTags.some(matches) ? 'yes' : 'no'),
        'In description: ' + (descriptions.some(matches) ? 'yes' : 'no'), 'In a heading: ' + (headings.some(heading => matches(heading.text)) ? 'yes' : 'no'),
        'In page text: ' + (matches(content) ? 'yes' : 'no'), 'Phone links: ' + all('a').filter(node => attr(node,'href')?.startsWith('tel:')).length,
        'Local schema type signals: ' + (schemaTypes.join(', ') || 'none detected'), ...labeledScore(page)].join('\n'));
    }
    case 'open-graph-preview': {
      const title = metas('og:title')[0] || titleTags[0] || '(untitled)';
      const description = metas('og:description')[0] || descriptions[0] || '';
      const url = resolved(metas('og:url')[0] ?? '', base) ?? options.url;
      const image = resolved(metas('og:image')[0] ?? '', base);
      return {...result([title, description, url, image, 'Missing Open Graph fields: ' + (['og:title','og:description','og:url','og:image'].filter(key => !metas(key)[0]).join(', ') || 'none')].filter(Boolean).join('\n')),
        preview: {kind: 'social', title, description, url, image}};
    }
    case 'website-technology-detector': {
      const htmlSignals = [
        ['WordPress', /\/wp-(?:content|includes)\//i], ['Next.js', /\/_next\/|__NEXT_DATA__/], ['Shopify', /cdn\.shopify\.com|\/cdn\/shop\//i],
        ['Webflow', /webflow\.js|website-files\.com/i], ['Wix', /wixstatic\.com/i], ['Squarespace', /squarespace\.com|squarespace-cdn\.com/i],
        ['Nuxt', /\/_nuxt\/|__NUXT__/], ['Drupal', /drupalSettings|\/core\/misc\/drupal/i], ['Google Tag Manager', /googletagmanager\.com\/gtm/i]
      ] as const;
      const scriptSignals = all('script').map(node => (attr(node,'src') ?? '') + ' ' + (attr(node,'id') ?? '')).join(' ');
      const resources = all('link').map(node => attr(node,'href') ?? '').join(' ');
      const imageSignals = images.map(image => image.source).join(' ');
      return result(['Generator declarations: ' + (metas('generator').join(', ') || 'none'),
        'Technology signatures: ' + (htmlSignals.filter(([, pattern]) => pattern.test(scriptSignals + ' ' + resources + ' ' + imageSignals)).map(([name]) => name).join(', ') || 'none recognized'),
        ...['server','x-powered-by','via'].map(name => name + ': ' + (header(options,name) || 'unavailable')),
        'Signatures are indicators and may include third-party assets.'].join('\n'));
    }
    case 'geo-readiness-checker':
    case 'answer-engine-optimization-checker': {
      const questions = headings.filter(heading => /\?$|^(what|how|why|when|where|who|which|can|does|is)\s/i.test(heading.text));
      const paragraphs = all('p').map(textOf).filter(Boolean);
      const first = paragraphs[0] ?? '';
      const geo = slug === 'geo-readiness-checker';
      const checklist: [boolean,string][] = geo ? [
        [!!schemaTypes.length, 'Structured data types declared'],
        [links.some(link => link.internal === false), 'Outbound source or reference link'],
        [/\b(?:author|written by|edited by)\b/i.test(content) || !!metas('author').length, 'Author signal'],
        [!!all('time').length || !!metas('article:modified_time').length, 'Publication or update date signal'],
        [questions.length > 0, 'Question-oriented heading']
      ] : [
        [questions.length > 0, 'Question-oriented heading'],
        [words(first).length >= 12 && words(first).length <= 80, 'Concise opening paragraph'],
        [all('ul').length + all('ol').length + all('dl').length > 0, 'Lists or definitions'],
        [schemaTypes.some(type => /^(FAQPage|HowTo|QAPage|Article)$/.test(type)), 'Relevant content schema type'],
        [headings.some(heading => heading.level === 2), 'H2 section structure']
      ];
      return result(['Editorial checks passed: ' + checklist.filter(([pass]) => pass).length + '/' + checklist.length,
        ...checklist.map(([pass, check]) => (pass ? 'Detected | ' : 'Review | ') + check),
        ...questions.slice(0, 10).map(heading => 'Question: ' + heading.text), 'These indicators do not predict inclusion in AI or answer engine results.'].join('\n'));
    }
    default: throw Error('This page analyzer is unavailable.');
  }
}
