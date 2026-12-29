import {certificate, fetchPublic, publicUrl, responseText, type PublicResponse} from './seo-http.ts';
import {checkBacklinks} from './seo-backlinks.ts';
import {inspectPage, pageAnalysis, pageScore} from './seo-page.ts';
import {coreVitals, lookupDns, registration, speedTest} from './seo-providers.ts';
import {httpUrl, result, robots, words} from './seo-shared.ts';
import type {SeoTool} from './seo-catalog.ts';

function status(response: PublicResponse) {
  return response.status + (response.statusText ? ' ' + response.statusText : '');
}

async function livePage(value: string, keyword?: string, signal?: AbortSignal) {
  const {response, chain} = await fetchPublic(value, {signal});
  const type = response.headers['content-type'] ?? '';
  if (type && !/^(?:text\/html|application\/xhtml\+xml)\b/i.test(type)) throw Error('The URL did not return an HTML page (HTTP ' + status(response) + ').');
  const page = inspectPage(responseText(response), {url: response.url, status: response.status, headers: response.headers, keyword});
  return {response, chain, page};
}

async function crawlSignals(target: string, agent: string, page: ReturnType<typeof inspectPage>, includeSitemap: boolean, signal: AbortSignal) {
  const url = httpUrl(target);
  const robotsUrl = new URL('/robots.txt', url);
  const fallback = new URL('/sitemap.xml', url).href;
  const signals: string[] = [];
  const obstacles: string[] = [];
  const canonicals = page.canonicals.map(item => item.absolute).filter(Boolean);
  if (page.options.status !== 200) obstacles.push('Page returned HTTP ' + page.options.status + '.');
  const metaDirectives = [...page.metas('robots'), ...page.metas(agent.toLowerCase())];
  const raw = page.options.headers?.['x-robots-tag'];
  const scoped: string[] = [];
  let scope = '';
  for (const value of (Array.isArray(raw) ? raw : raw ? [raw] : [])) {
    scope = '';
    for (const part of value.split(',')) {
      const match = /^\s*([a-z_-]+)\s*:\s*(.*)$/i.exec(part);
      if (match && !['unavailable_after','max-snippet','max-image-preview','max-video-preview'].includes(match[1].toLowerCase())) {
        scope = match[1].toLowerCase();
        if (scope === agent.toLowerCase()) scoped.push(match[2]);
      } else if (!scope || scope === agent.toLowerCase()) scoped.push(part);
    }
  }
  if ([...metaDirectives, ...scoped].some(value => /(?:^|[\s,])(?:noindex|none)(?:$|[\s,])/i.test(value))) obstacles.push('A noindex directive applies to ' + agent + '.');
  if (canonicals.some(canonical => canonical !== url.href)) obstacles.push('Canonical points to another URL.');
  if (page.canonicals.length > 1) signals.push('Multiple canonical declarations.');
  let sitemap = fallback;
  let robotsKnown = false;
  try {
    const {response} = await fetchPublic(robotsUrl.href, {signal});
    signals.push('Robots.txt: ' + status(response));
    if (response.status >= 200 && response.status < 300) {
      const reading = robots(responseText(response), url, agent);
      sitemap = reading.sitemaps[0] ?? fallback;
      robotsKnown = true;
      if (!reading.allowed) obstacles.push('Robots.txt blocks ' + agent + ' at rule line ' + reading.rule?.line + '.');
      if (reading.issues.length) signals.push('Robots.txt parser notes: ' + reading.issues.length + '.');
    } else {
      robotsKnown = response.status >= 400 && response.status < 500 && response.status !== 429;
    }
  } catch {
    signals.push('Robots.txt could not be checked.');
  }
  if (includeSitemap) {
    try {
      const {response} = await fetchPublic(sitemap, {body: false, signal});
      signals.push('Sitemap: ' + status(response) + ' | ' + response.url + ' (HTTP reachability)');
    } catch {
      signals.push('Sitemap could not be checked.');
    }
  }
  return [obstacles.length ? 'Potential indexing obstacles found.' : robotsKnown ? 'No indexing obstacles detected in these checks.' : 'Indexability checks incomplete.',
    ...obstacles, ...signals, 'Actual search engine indexing status requires search engine data.'];
}

async function report(slug: string, input: string, agent = 'Googlebot') {
  if (!/^[a-z_-]+$/i.test(agent)) throw Error('Enter a crawler token such as Googlebot.');
  const signal = AbortSignal.timeout(16000);
  const {response, chain, page} = await livePage(input, undefined, signal);
  const includeSitemap = slug !== 'url-indexability-checker';
  const signals = await crawlSignals(response.url, agent, page, includeSitemap, signal);
  const score = pageScore(page);
  const details = ['Requested URL: ' + input, 'Final URL: ' + response.url, 'HTTP status: ' + status(response),
    'Redirects: ' + (chain.length - 1), 'Title: ' + (page.titleTags[0] || '(missing)'), 'Description: ' + (page.descriptions[0] || '(missing)')];
  const counts = ['On-page score: ' + score.score + '/100', 'Main content words: ' + words(page.content).length, 'Links: ' + page.links.length,
    'Images: ' + page.images.length, 'Structured data types: ' + (page.schemaTypes.join(', ') || 'none detected')];
  if (slug === 'url-indexability-checker') return result([...details, '', ...signals].join('\n'));
  if (slug === 'seo-report-generator') {
    const bullets = (items: string[]) => items.map(value => '- ' + value.replace(/[\n\r]+/g, ' ').replace(/[<>]/g, match => match === '<' ? '&lt;' : '&gt;'));
    return result(['# SEO report', '', ...bullets(details), '', '## Indexing signals', '', ...bullets(signals), '', '## On-page findings', '', ...bullets(counts),
      ...bullets(score.checks.map(([pass,label]) => (pass ? 'Pass: ' : 'Review: ') + label))].join('\n'));
  }
  return result([...details, '', ...signals, '', ...counts, ...score.checks.map(([pass,label]) => (pass ? 'Pass | ' : 'Review | ') + label)].join('\n'));
}

async function brokenLinks(input: string) {
  const signal = AbortSignal.timeout(16000);
  const {page} = await livePage(input, undefined, signal);
  const targets = [...new Set(page.links.filter(link => link.internal).map(link => {
    const url = httpUrl(link.url); url.hash = ''; return url.href;
  }))];
  const selected = targets.slice(0, 10);
  const checked = [];
  for (let offset = 0; offset < selected.length; offset += 3) {
    const rows = await Promise.all(selected.slice(offset, offset + 3).map(async link => {
      try {
        const {response, chain} = await fetchPublic(link, {body: false, signal: AbortSignal.any([signal, AbortSignal.timeout(5000)])});
        const label = [404,410].includes(response.status) ? 'Broken' :
          response.status >= 400 ? 'HTTP error' : response.status >= 300 ? 'Unresolved redirect' : 'OK';
        return label + ' | ' + status(response) + ' | ' + link + (chain.length > 1 ? ' → ' + response.url : '');
      } catch {
        return 'Unverified | ' + link;
      }
    }));
    checked.push(...rows);
  }
  return result(['Checked ' + selected.length + ' of ' + targets.length + ' unique same-host URLs.', ...checked].join('\n'));
}

async function competition(first: string, second: string) {
  const signal = AbortSignal.timeout(12000);
  const [ours, theirs] = await Promise.all([livePage(first, undefined, signal), livePage(second, undefined, signal)]);
  const rows = (entry: typeof ours, label: string) => {
    const {page, response} = entry;
    return [label + ' | ' + response.url, 'HTTP: ' + status(response), 'Score: ' + pageScore(page).score + '/100',
      'Title: ' + (page.titleTags[0] ?? '(missing)'), 'Description: ' + (page.descriptions[0] ?? '(missing)'), 'Content words: ' + words(page.content).length,
      'Headings: ' + page.headings.length, 'Internal links: ' + page.links.filter(link => link.internal === true).length,
      'Outbound links: ' + page.links.filter(link => link.internal === false).length, 'Structured data: ' + (page.schemaTypes.join(', ') || 'none detected')];
  };
  return result([...rows(ours, 'Your page'), '', ...rows(theirs, 'Competitor page')].join('\n'));
}

async function minify(slug: string, source: string) {
  switch (slug) {
    case 'html-minifier': {
      const {minify} = await import('html-minifier-terser');
      return result(await minify(source, {collapseWhitespace: true, conservativeCollapse: true, removeComments: true, useShortDoctype: true}));
    }
    case 'css-minifier': {
      const {transform} = await import('lightningcss');
      return result(Buffer.from(transform({filename: 'input.css', code: Buffer.from(source), minify: true}).code).toString('utf8'));
    }
    case 'javascript-minifier': {
      const {transform} = await import('esbuild');
      return result((await transform(source, {loader: 'js', minify: true, legalComments: 'inline'})).code);
    }
    default: throw Error('Unknown minifier.');
  }
}

export async function runRemote(tool: SeoTool, values: string[]) {
  const [a,b,c,d,e] = values;
  switch (tool.slug) {
    case 'html-minifier':
    case 'css-minifier':
    case 'javascript-minifier': return minify(tool.slug, a);
    case 'http-status-code-checker':
    case 'server-response-time-checker': {
      const {response} = await fetchPublic(a, {body: false, follow: false});
      return result([response.url, 'HTTP ' + status(response),
        ...(tool.slug === 'server-response-time-checker' ? ['Time to response headers: ' + response.elapsedMs + ' ms', 'Includes DNS, connection and HTTPS negotiation from this server.'] : []),
        ...(response.headers.location ? ['Location: ' + response.headers.location] : [])].join('\n'));
    }
    case 'redirect-checker': {
      const {chain, response} = await fetchPublic(a, {body: false});
      return result([...(chain.map(item => status(item) + ' | ' + item.url)), 'Final URL: ' + response.url, 'Redirects: ' + (chain.length - 1)].join('\n'));
    }
    case 'page-size-checker': {
      const {response} = await fetchPublic(a);
      return result([response.url, 'HTTP ' + status(response), 'Response body: ' + response.body.length + ' bytes (' + (response.body.length/1024).toFixed(2) + ' KiB)',
        'Content type: ' + (response.headers['content-type'] ?? 'unspecified'), 'Content encoding: ' + (response.headers['content-encoding'] ?? 'identity'),
        'Includes the main response body only.'].join('\n'));
    }
    case 'broken-link-checker': return brokenLinks(a);
    case 'url-indexability-checker': return report(tool.slug, a, b || 'Googlebot');
    case 'website-seo-audit':
    case 'seo-report-generator': return report(tool.slug, a);
    case 'competitor-seo-analyzer': return competition(a,b);
    case 'dns-lookup-tool': return lookupDns(a,b);
    case 'ssl-certificate-checker': return result(await certificate(a));
    case 'whois-rdap-lookup':
    case 'domain-availability-checker':
    case 'domain-age-checker': return registration(tool.slug, a);
    case 'backlink-checker':
    case 'referring-domain-checker':
    case 'anchor-text-analyzer':
    case 'domain-authority-checker':
    case 'page-authority-checker': return checkBacklinks(tool.slug, a, b, async (source, signal) => {
      const {page, response} = await livePage(source, undefined, signal);
      return {links: page.links, url: response.url, status: response.status};
    });
    case 'website-speed-test': return speedTest(a,b);
    case 'core-web-vitals-checker': return coreVitals(a,b,[c,d,e]);
    default: {
      if (tool.mode !== 'page') throw Error('This tool does not accept a live URL.');
      const target = publicUrl(a).href;
      const {page} = await livePage(target, c);
      return pageAnalysis(tool.slug, page);
    }
  }
}
