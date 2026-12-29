import {getDomain} from 'tldts';
import {publicUrl} from './seo-http.ts';
import type {inspectPage} from './seo-page.ts';
import {lines, result} from './seo-shared.ts';

type PageLinks = ReturnType<typeof inspectPage>['links'];
type LoadSource = (url: string, signal: AbortSignal) => Promise<{url: string; status: number; links: PageLinks}>;
type Hit = {source: string; domain: string; url: string; anchor: string; rel: string; followed: boolean};
type Check = {source: string; details: string; hits: Hit[]; verified: boolean};

function linkTarget(input: string, slug: string) {
  const explicitPage = /^https?:\/\//i.test(input);
  const base = publicUrl(explicitPage ? input : 'https://' + input);
  const root = getDomain(base.hostname, {allowPrivateDomains: true});
  if (!root) throw Error('Enter a public target domain or an absolute page URL.');
  if (slug === 'page-authority-checker' && !explicitPage) throw Error('Enter an absolute page URL starting with https:// or http://.');
  const domainWide = slug === 'domain-authority-checker' || !explicitPage;
  return {
    root,
    label: domainWide ? root : base.href,
    matches(href: string) {
      try {
        const link = new URL(href);
        link.hash = '';
        return domainWide ? getDomain(link.hostname, {allowPrivateDomains: true}) === root : link.href === base.href;
      } catch {
        return false;
      }
    }
  };
}

export async function checkBacklinks(slug: string, input: string, sourceInput: string, load: LoadSource) {
  const target = linkTarget(input, slug);
  const sources = [...new Set(lines(sourceInput).map((value, index) => {
    try { return publicUrl(value).href; }
    catch { throw Error('Enter an absolute public HTTP or HTTPS URL on source line ' + (index + 1) + '.'); }
  }))];
  if (!sources.length || sources.length > 10) throw Error('Supply between 1 and 10 unique source page URLs per check.');

  const checked: Check[] = [];
  const deadline = AbortSignal.timeout(16000);
  for (let offset = 0; offset < sources.length; offset += 3) {
    const batch = await Promise.all(sources.slice(offset, offset + 3).map(async source => {
      const empty = {source, hits: [], verified: false};
      try {
        const signal = AbortSignal.any([deadline, AbortSignal.timeout(5000)]);
        const page = await load(source, signal);
        if (page.status !== 200) return {...empty, details: 'Unverified | HTTP ' + page.status};
        const domain = getDomain(new URL(page.url).hostname, {allowPrivateDomains: true});
        if (!domain) return {...empty, details: 'Unverified | no registrable source domain'};
        if (domain === target.root) return {...empty, details: 'Excluded | same registrable domain'};
        const hits = page.links.filter(link => target.matches(link.url)).slice(0, 100).map(link => ({
          source: page.url, domain, url: link.url, anchor: link.text, rel: link.rel,
          followed: !link.rel.toLowerCase().split(/\s+/).some(token => ['nofollow', 'ugc', 'sponsored'].includes(token))
        }));
        const details = hits.length ? hits.length + ' matching link(s)' : 'No matching link';
        return {source, details, hits, verified: true};
      } catch {
        return {...empty, details: 'Unverified | page unavailable or response unreadable'};
      }
    }));
    checked.push(...batch);
  }

  const unique = new Map<string, Hit>();
  for (const hit of checked.flatMap(check => check.hits)) {
    unique.set(JSON.stringify([hit.source, hit.url, hit.anchor, hit.rel]), hit);
  }
  const hits = [...unique.values()];
  const domains = new Map<string, Hit[]>();
  for (const hit of hits) {
    const refs = domains.get(hit.domain) ?? [];
    refs.push(hit);
    domains.set(hit.domain, refs);
  }
  const linkedPages = new Set(hits.map(hit => hit.source));
  const verified = checked.filter(check => check.verified).length;
  const summary = [
    'Target: ' + target.label,
    'External source pages verified: ' + verified + '/' + sources.length,
    'Unique backlink records: ' + hits.length,
    'Referring domains in sample: ' + domains.size
  ];
  const sourceResults = ['', 'Source checks:', ...checked.map(check => check.details + ' | ' + check.source)];

  if (slug.endsWith('-authority-checker')) {
    const followedDomains = [...domains.values()].filter(refs => refs.some(hit => hit.followed)).length;
    const breadth = Math.min(60, domains.size * 6);
    const followed = Math.min(25, followedDomains * 5);
    const coverage = Math.min(15, linkedPages.size * 3);
    return result([
      ...summary,
      'Sample backlink score: ' + (verified ? (breadth + followed + coverage) + '/100' : 'unavailable'),
      'Scoring: ' + breadth + '/60 referring domains, ' + followed + '/25 domains with a link without nofollow, ugc or sponsored, ' + coverage + '/15 distinct linking pages.',
      'This score describes the supplied source sample.',
      ...sourceResults
    ].join('\n'));
  }
  if (slug === 'referring-domain-checker') {
    return result([...summary, '', ...[...domains].sort((a,b) => b[1].length - a[1].length).map(([domain, refs]) =>
      domain + ' | ' + new Set(refs.map(hit => hit.source)).size + ' linking page(s) | ' + refs.length + ' link record(s)'), ...sourceResults].join('\n'));
  }
  if (slug === 'anchor-text-analyzer') {
    const anchors = new Map<string, {label: string; count: number}>();
    for (const hit of hits) {
      const label = hit.anchor || '(empty anchor)';
      const key = label.toLowerCase();
      const entry = anchors.get(key) ?? {label, count: 0};
      entry.count++;
      anchors.set(key, entry);
    }
    return result([...summary, '', ...[...anchors.values()].sort((a,b) => b.count - a.count).map(item => item.count + ' | ' + item.label), ...sourceResults].join('\n'));
  }
  return result([...summary, '', ...hits.map(hit => hit.source + ' → ' + hit.url + ' | ' +
    (hit.anchor || '(empty anchor)') + (hit.rel ? ' | rel=' + hit.rel : '')), ...sourceResults].join('\n'));
}
