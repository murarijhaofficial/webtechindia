import {escapeHtml} from './logic.ts';
import {profileChecks, type SeoTool} from './seo-catalog.ts';
import {codepoints, csv, httpUrl, lines, pairs, readability, result, robots, words, type SeoResult} from './seo-shared.ts';
import {searchRank} from './seo-rank.ts';
import {schemaResult, validateJsonLd} from './seo-schema.ts';
import {runKeywordTool} from './seo-keywords.ts';
import {manualVitals} from './seo-vitals.ts';

function reviewUrl(place: string) {
  if (!/^[A-Za-z0-9_-]{8,300}$/.test(place)) throw Error('Enter a Google Place ID.');
  return 'https://search.google.com/local/writereview?placeid=' + encodeURIComponent(place);
}

function size(value: string) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 10000) throw Error('Dimensions must be whole numbers between 1 and 10,000.');
  return n;
}

function diff(a: string, b: string) {
  const left = a.split(/\r?\n/);
  const right = b.split(/\r?\n/);
  if (Math.max(left.length, right.length) > 5000 || left.length * right.length > 1_000_000) throw Error('Compare shorter sections to keep the line comparison responsive.');
  const table = Array.from({length: left.length + 1}, () => new Uint32Array(right.length + 1));
  for (let x = left.length - 1; x >= 0; x--) {
    for (let y = right.length - 1; y >= 0; y--) {
      table[x][y] = left[x] === right[y] ? 1 + table[x+1][y+1] : Math.max(table[x+1][y], table[x][y+1]);
    }
  }
  const output = [];
  let x = 0, y = 0;
  while (x < left.length || y < right.length) {
    if (x < left.length && y < right.length && left[x] === right[y]) { output.push('  ' + left[x++]); y++; }
    else if (x < left.length && (y === right.length || table[x+1][y] >= table[x][y+1])) output.push('- ' + left[x++]);
    else output.push('+ ' + right[y++]);
  }
  return output.join('\n');
}

function overlap(a: string, b: string, sourceOnly: boolean) {
  const left = words(a);
  const right = words(b);
  const width = Math.min(sourceOnly ? 6 : 4, left.length, right.length);
  if (!width) throw Error('Enter at least one word in each text.');
  const shingles = (tokens: string[]) => tokens.slice(width - 1).map((_, index) => tokens.slice(index, index + width).join(' '));
  const input = shingles(left);
  const expected = new Set(shingles(right));
  const shared = [...new Set(input)].filter(phrase => expected.has(phrase));
  const percent = sourceOnly
    ? input.filter(phrase => expected.has(phrase)).length / input.length
    : shared.length / new Set([...input, ...expected]).size;
  return [
    (sourceOnly ? 'Source overlap: ' : 'Phrase similarity: ') + (percent * 100).toFixed(1) + '%',
    'Exact text match: ' + (a === b ? 'yes' : 'no'),
    'Phrase size: ' + width + ' words',
    'Matching phrases (up to 20): ' + (shared.slice(0, 20).join(' | ') || 'none')
  ].join('\n');
}

function summarize(value: string, count: number) {
  const sentences = value.match(/[^.!?\n]+(?:[.!?]+|$|\n)/g)?.map(item => item.trim()).filter(Boolean) ?? [];
  const frequency = new Map<string, number>();
  for (const word of words(value).filter(word => word.length > 3 && !/^(the|this|that|with|from|they|their|there|have|your|what|were|will|about|when|which)$/.test(word))) {
    frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  return sentences.map((sentence, index) => {
    const terms = new Set(words(sentence));
    return {sentence, index, score: [...terms].reduce((score, word) => score + Math.log1p(frequency.get(word) ?? 0), 0) / Math.sqrt(Math.max(1, terms.size))};
  }).sort((x, y) => y.score - x.score).slice(0, count).sort((x, y) => x.index - y.index).map(item => item.sentence).join(' ');
}

function googleMap(value: string) {
  if (/^https?:/i.test(value)) {
    const link = httpUrl(value);
    if (!['www.google.com', 'maps.google.com'].includes(link.hostname) || link.protocol !== 'https:' ||
      !(/^\/maps\/embed\/?$/.test(link.pathname) || link.searchParams.get('output') === 'embed')) {
      throw Error('Use a Google Maps iframe embed URL or enter a business address.');
    }
    return link.href;
  }
  const link = new URL('https://maps.google.com/maps');
  link.searchParams.set('q', value);
  link.searchParams.set('output', 'embed');
  return link.href;
}

export function runLocal(tool: SeoTool, values: string[]): SeoResult {
  if (tool.category === 'Keyword') {
    const output = runKeywordTool(tool.slug, values);
    if (!output) throw Error('Unknown keyword tool.');
    return output;
  }
  const [a,b,c,d,e,f,g] = values;
  const esc = escapeHtml;
  const url = (value: string) => httpUrl(value).href;
  if (tool.slug.endsWith('-schema-generator')) return schemaResult(tool.slug, values);
  switch (tool.slug) {
    case 'core-web-vitals-checker': return manualVitals(url(a), b, [c,d,e]);
    case 'character-counter': {
      if (typeof a !== 'string' || !a.length || a.length > 250_000) throw Error('Enter 1 to 250,000 characters of text.');
      const graphemes = new Intl.Segmenter(undefined, {granularity: 'grapheme'}).segment(a);
      let count = 0;
      for (const _ of graphemes) count++;
      return result(['Grapheme clusters: ' + count, 'Unicode code points: ' + codepoints(a),
        'Whitespace code points: ' + (a.match(/\s/gu)?.length ?? 0), 'UTF-8 bytes: ' + new TextEncoder().encode(a).length].join('\n'));
    }
    case 'serp-rank-checker':
    case 'keyword-position-tracker': return searchRank(a, b, c, d);
    case 'google-serp-preview': {
      const preview = {kind: 'search' as const, title: a, description: b, url: url(c), mobile: d === 'mobile'};
      return {...result(a + '\n' + c + '\n' + b + '\n\nApproximate preview. Google can rewrite titles and descriptions.'), preview};
    }
    case 'xml-sitemap-generator': {
      const urls = [...new Set(lines(a).map(value => {
        const link = httpUrl(value); link.hash = ''; return link.href;
      }))];
      if (urls.length > 5000) throw Error('Include at most 5,000 URLs per export.');
      if (urls.some(item => new URL(item).origin !== new URL(urls[0]).origin || item.length >= 2048)) throw Error('Use one origin and URLs shorter than 2,048 characters.');
      return result('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        urls.map(item => '  <url><loc>' + esc(item) + '</loc></url>').join('\n') + '\n</urlset>');
    }
    case 'robots-txt-generator': {
      const allow = lines(c);
      const disallow = lines(b);
      if (!/^(?:\*|[a-z_-]+)$/i.test(a || '*') || [...allow, ...disallow].some(path => !path.startsWith('/') || /[#\s]/.test(path))) {
        throw Error('Use a valid crawler token and paths beginning with /. URL-encode spaces and # characters.');
      }
      return result(['User-agent: ' + (a || '*'), ...((disallow.length || allow.length) ? disallow.map(path => 'Disallow: ' + path) : ['Disallow:']),
        ...allow.map(path => 'Allow: ' + path), ...(d ? ['', 'Sitemap: ' + url(d)] : [])].join('\n') + '\n');
    }
    case 'robots-txt-validator': {
      const findings = robots(a, b ? httpUrl(b) : undefined, c || 'Googlebot');
      return result([findings.groups + ' crawler group(s)', ...findings.sitemaps.map(item => 'Sitemap: ' + item),
        ...(findings.issues.length ? findings.issues : ['No rule syntax issues found.']),
        ...(b ? [(c || 'Googlebot') + ': ' + (findings.allowed ? 'allowed' : 'disallowed') + (findings.rule ? ' (line ' + findings.rule.line + ')' : ' (no matching rule)')] : [])].join('\n'));
    }
    case 'hreflang-tag-generator': {
      const seen = new Set<string>();
      return result(pairs(a, ' ').map(([locale, target]) => {
        const language = locale.toLowerCase();
        if (!/^(?:x-default|[a-z]{2}(?:-[a-z]{4})?(?:-[a-z]{2})?)$/i.test(locale) || seen.has(language)) throw Error('Use unique locale codes such as en, en-IN or x-default.');
        seen.add(language);
        return '<link rel="alternate" hreflang="' + esc(locale) + '" href="' + esc(url(target)) + '">';
      }).join('\n'));
    }
    case 'lazy-loading-code-generator': {
      const attributes = ' src="' + esc(url(b)) + '" width="' + size(d) + '" height="' + size(e) + '" loading="lazy"';
      return result(a === 'Image' ? '<img' + attributes + ' alt="' + esc(c) + '" decoding="async">' :
        '<iframe' + attributes + ' title="' + esc(c) + '"></iframe>');
    }
    case 'readability-checker': return result(readability(a));
    case 'plagiarism-checker': return result(overlap(a, b, true));
    case 'duplicate-content-checker': return result(overlap(a, b, false));
    case 'text-comparison-tool': return result(diff(a, b));
    case 'text-summarizer': return result(summarize(a, Number(b)));
    case 'blog-title-generator':
      return result([a + ': A Practical Guide' + (b ? ' for ' + b : ''), 'How to Get Started with ' + a, 'Common ' + a + ' Mistakes and How to Avoid Them',
        a + ' Checklist: What to Know Before You Begin', 'How to Choose the Right Approach to ' + a, a + ' Explained with Examples'].join('\n'));
    case 'content-outline-generator':
      return result(['# ' + a, '', b ? 'Audience: ' + b : 'Audience: readers new to the topic', '', '## What ' + a + ' means', 'Define the topic and explain why it matters.',
        '', '## Before you start', 'List prerequisites and who benefits.', '', '## Step-by-step guide', 'Show the process using one concrete example.',
        '', '## Common mistakes', 'Explain how to spot and fix them.', '', '## How to evaluate your results', 'Give readers a way to measure progress.', '', '## Frequently asked questions'].join('\n'));
    case 'faq-generator':
      return result(['What is ' + a + '?\nAnswer prompt: define it in plain language.', 'Who is ' + a + ' for?\nAnswer prompt: describe the typical audience and use cases.',
        'How do I get started with ' + a + '?\nAnswer prompt: explain the first steps and prerequisites.', 'What does ' + a + ' cost?\nAnswer prompt: describe factors that affect pricing.', 'How can I tell if ' + a + ' is working?\nAnswer prompt: give a measurable result.'].join('\n\n'));
    case 'json-ld-validator': return validateJsonLd(a);
    case 'google-review-link-generator': return result(reviewUrl(a));
    case 'google-review-qr-code-generator': return {...result(reviewUrl(a)), preview: {kind: 'image', title: 'Google review QR code'}};
    case 'google-business-profile-audit': {
      const yes = values.filter(value => value === 'Yes').length;
      const no = values.filter(value => value === 'No').length;
      return result(['Verified checks passed: ' + yes + '/' + (yes + no) + ' • Unverified: ' + (values.length - yes - no),
        ...profileChecks.map((label, index) => values[index] + ' | ' + label)].join('\n'));
    }
    case 'local-keyword-generator':
      return result([...new Set(lines(b).flatMap(city => [a + ' in ' + city, city + ' ' + a, 'best ' + a + ' in ' + city, a + ' near ' + city, a + ' near me (' + city + ' targeting)']))].join('\n'));
    case 'nap-consistency-checker': {
      const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
      const phone = (value: string) => value.replace(/\D/g, '');
      return result(lines(d).map((line, index) => {
        const [listing, name, address, number, extra] = line.split('|').map(value => value.trim());
        if (!listing || !name || !address || !number || extra !== undefined) throw Error('Enter four values on listing line ' + (index + 1) + '.');
        const differences = [normalize(a) !== normalize(name) && 'name', normalize(b) !== normalize(address) && 'address', phone(c) !== phone(number) && 'phone'].filter(Boolean);
        return listing + ': ' + (differences.length ? 'Review ' + differences.join(', ') : 'Matches');
      }).join('\n'));
    }
    case 'google-maps-embed-generator':
      return result('<iframe src="' + esc(googleMap(a)) + '" width="600" height="450" style="border:0;max-width:100%" loading="lazy" title="Business location" referrerpolicy="no-referrer-when-downgrade"></iframe>');
    case 'local-business-citation-tracker': {
      const rows = lines(a).map((line, index) => {
        const [directory, listing, status, extra] = line.split('|').map(value => value.trim());
        if (!directory || !listing || !status || extra !== undefined) throw Error('Enter directory, URL and status on line ' + (index + 1) + '.');
        return [directory, url(listing), status];
      });
      return result(csv([['Directory', 'Listing URL', 'Status'], ...rows]));
    }
    case 'service-area-page-generator':
      return result(['# ' + a + ' in ' + b, '', c + ' provides ' + a + ' in ' + b + '.', '', '## Local experience', d,
        '', '## Request a quote', 'Tell us about your project and where you need help in ' + b + '.', '', '[Contact ' + c.replace(/[\[\]]/g, '') + '](' + url(e).replace(/[()]/g, encodeURIComponent) + ')'].join('\n'));
    case 'open-graph-generator': {
      const properties = {title: a, description: b, url: url(c), type: f, ...(e ? {site_name: e} : {}), ...(d ? {image: url(d)} : {}), ...(d && g ? {'image:alt': g} : {})};
      return result(Object.entries(properties).map(([name, value]) => '<meta property="og:' + name + '" content="' + esc(value) + '">').join('\n'));
    }
    case 'social-card-generator':
      return {...result(a + '\n' + b + (c ? '\n' + c : '')), preview: {kind: 'image', title: a}};
    case 'youtube-title-generator': {
      const audience = b ? ' for ' + b : '';
      const variants = ['How to Get Started with ' + a + audience, a + ' Explained' + audience, a + ': A Step-by-Step Walkthrough', 'What I Wish I Knew About ' + a, a + ' Mistakes to Avoid'];
      return result(variants.map(title => Array.from(title).slice(0,100).join('')).join('\n'));
    }
    case 'youtube-description-generator':
      return result([a, '', b, '', ...(c ? ['Learn more: ' + url(c), ''] : []), 'Subscribe for more videos about ' + a + '.'].join('\n'));
    case 'youtube-tag-generator':
      return result([...new Set([a, a + ' tutorial', a + ' guide', ...b.split(/[,\n]/)].map(tag => tag.trim().toLowerCase()).filter(Boolean))].reduce((tags, tag) =>
        tags.length + tag.length + (tags ? 2 : 0) > 500 ? tags : tags + (tags ? ', ' : '') + tag, '') || 'Enter a shorter video topic.');
    case 'hashtag-generator':
      return result([...new Set(a.split(/[,\n]/).map(phrase => phrase.replace(/[^\p{L}\p{N}_]/gu, '').toLowerCase()).filter(phrase => /\p{L}/u.test(phrase)))].map(tag => '#' + tag).join(' ') || 'No usable hashtag terms found.');
    case 'social-media-character-counter': {
      const limits: Record<string,number> = {'X post': 280, 'Instagram caption': 2200, 'LinkedIn post': 3000, 'YouTube title': 100, 'YouTube description': 5000};
      const count = codepoints(b);
      return result([a + ': ' + count + ' / ' + limits[a], count <= limits[a] ? (limits[a] - count) + ' characters remaining' : (count - limits[a]) + ' characters over the limit',
        'Measured in Unicode code points. Platforms can apply different weighting to links and emoji.'].join('\n'));
    }
    default: throw Error('This tool is unavailable.');
  }
}
