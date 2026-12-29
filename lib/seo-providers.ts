import {domainToASCII} from 'node:url';
import {getDomain, parse as parseDomain} from 'tldts';
import {fetchPublic, publicUrl, responseText} from './seo-http.ts';
import {httpUrl, result, type SeoResult} from './seo-shared.ts';

export function hostname(value: string, dns = false) {
  const raw = value.endsWith('.') ? value.slice(0,-1) : value;
  const name = domainToASCII(raw).toLowerCase();
  const label = dns ? /^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)$/ : /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)$/;
  if (!name || name.length > 253 || !name.includes('.') || !name.split('.').every(part => label.test(part)) || !/[a-z]/.test(name.split('.').at(-1) ?? '')) {
    throw Error('Enter a valid hostname, such as example.com.');
  }
  return name;
}

function credential(key: string, provider: string) {
  if (!key) throw Error('Enter your ' + provider + ' API key to look up live data.');
  if (!/^[\x21-\x7e]{8,500}$/.test(key)) throw Error('Enter a valid ' + provider + ' API key.');
  return key;
}

class ProviderQuotaError extends Error {}

async function providerFetch(provider: string, url: URL | string, init: RequestInit = {}, allowMissing = false, timeout = 12000) {
  let response: Response;
  try {
    response = await fetch(url, {...init, redirect: 'error', cache: init.cache ?? 'no-store', signal: AbortSignal.timeout(timeout)});
  } catch {
    throw Error(provider + ' could not be reached within the request limit. Try again shortly.');
  }
  if (response.status === 404 && allowMissing) return null;
  if (response.status === 401 || response.status === 403) throw Error(provider + ' rejected the request. Check the API key and access.');
  if (response.status === 429) throw new ProviderQuotaError(provider + ' rate limit or quota reached. Try again later or check your account quota.');
  if (!response.ok) throw Error(provider + ' returned HTTP ' + response.status + '. Check the input and try again.');
  return response;
}

export async function lookupDns(name: string, type: string) {
  const query = new URL('https://dns.google/resolve');
  query.search = new URLSearchParams({name: hostname(name, true), type, edns_client_subnet: '0.0.0.0/0'}).toString();
  const data = await (await providerFetch('Google Public DNS', query))!.json() as {Status: number; Answer?: unknown[]; Authority?: unknown[]; AD?: boolean};
  return result(JSON.stringify({resolver: 'Google Public DNS', status: data.Status, description: ({0:'NOERROR',1:'FORMERR',2:'SERVFAIL',3:'NXDOMAIN',4:'NOTIMP',5:'REFUSED'} as Record<number,string>)[data.Status] ?? 'Other DNS response', dnssecAuthenticated: data.AD ?? false,
    answers: data.Answer ?? [], ...(data.Authority ? {authority: data.Authority} : {})}, null, 2));
}

type Rdap = {ldhName?: string; unicodeName?: string; status?: string[]; events?: {eventAction?: string; eventDate?: string}[]; nameservers?: {ldhName?: string}[]; entities?: {handle?: string; roles?: string[]; publicIds?: unknown[]}[]; errorCode?: number};

export async function registration(slug: string, value: string) {
  const domain = hostname(value);
  const parsed = parseDomain(domain);
  if (parsed.domain !== domain || !parsed.isIcann) throw Error('Enter a registrable domain such as example.com.');
  const registry = await (await providerFetch('IANA RDAP bootstrap', 'https://data.iana.org/rdap/dns.json', {cache: 'force-cache', next: {revalidate: 86400}}))!.json() as {services: [string[],string[]][]};
  const candidates = registry.services.flatMap(([suffixes, services]) => suffixes
    .filter(suffix => domain.endsWith('.' + suffix)).map(suffix => ({suffix, services}))).sort((a,b) => b.suffix.length - a.suffix.length);
  const endpoint = candidates[0]?.services.find(service => service.startsWith('https://'));
  if (!endpoint) throw Error('No HTTPS RDAP service is listed for this suffix.');
  const {response} = await fetchPublic(new URL('domain/' + encodeURIComponent(domain), endpoint.endsWith('/') ? endpoint : endpoint + '/').href);
  if (response.status === 404) {
    return result(slug === 'domain-availability-checker' ? 'No registration found in registry RDAP for ' + domain + '. Confirm with a registrar, since names can be reserved or restricted.' :
      'Registry RDAP returned no registration record for ' + domain + '.');
  }
  if (response.status !== 200) throw Error('The RDAP registry returned HTTP ' + response.status + '.');
  const data = JSON.parse(responseText(response)) as Rdap;
  if (data.errorCode || !data.ldhName && !data.unicodeName) throw Error('The registry did not return a domain object.');
  if (slug === 'domain-availability-checker') return result(domain + ' is registered according to registry RDAP.');
  const created = data.events?.find(event => event.eventAction === 'registration' && Number.isFinite(Date.parse(event.eventDate ?? '')))?.eventDate;
  if (slug === 'domain-age-checker') {
    if (!created) return result('The registry record does not list a valid registration date.');
    return result(['Domain: ' + domain, 'Registration date: ' + new Date(created).toISOString().slice(0,10),
      'Age: ' + Math.max(0, Math.floor((Date.now() - Date.parse(created)) / 86_400_000)) + ' days'].join('\n'));
  }
  return result(JSON.stringify({domain: data.ldhName ?? domain, unicodeName: data.unicodeName, source: response.url, status: data.status, events: data.events,
    nameservers: data.nameservers?.map(server => server.ldhName), entities: data.entities?.map(entity => ({handle: entity.handle, roles: entity.roles, publicIds: entity.publicIds}))}, null, 2));
}

export async function mozLookup(slug: string, target: string, apiKey: string) {
  const key = credential(apiKey, 'Moz');
  const link = httpUrl(target.includes('://') ? target : 'https://' + target);
  const root = getDomain(link.hostname, {allowPrivateDomains: true});
  if (!root) throw Error('Enter a public domain or page URL.');
  const authority = slug === 'domain-authority-checker' || slug === 'page-authority-checker';
  const isRoot = link.pathname === '/' && !link.search;
  const endpoint = authority ? 'url_metrics' : slug === 'referring-domain-checker' ? 'linking_root_domains' : slug === 'anchor-text-analyzer' ? 'anchor_text' : 'links';
  const domainTarget = slug === 'domain-authority-checker' || (isRoot && !authority);
  const targetValue = domainTarget ? root : link.origin + link.pathname + link.search;
  const payload = authority ? {targets: [targetValue]} : {target: targetValue, scope: isRoot ? 'root_domain' : 'page', limit: 25};
  const response = await providerFetch('Moz', 'https://lsapi.seomoz.com/v2/' + endpoint, {
    method: 'POST', headers: {'Content-Type': 'application/json', 'x-moz-token': key}, body: JSON.stringify(payload)
  });
  const data = await response!.json() as {results?: Record<string,unknown>[]};
  if (!Array.isArray(data.results)) throw Error('Moz returned an unrecognized results format.');
  if (!authority) return result(JSON.stringify({provider: 'Moz Links', target: targetValue, count: data.results.length, results: data.results.slice(0,25)}, null, 2));
  const domainAuthority = slug === 'domain-authority-checker';
  const score = data.results[0]?.[domainAuthority ? 'domain_authority' : 'page_authority'];
  return result(['Source: Moz Links API', 'Target: ' + targetValue,
    (domainAuthority ? 'Domain Authority: ' : 'Page Authority: ') + (typeof score === 'number' ? score + '/100' : 'unavailable')].join('\n'));
}

export async function searchRank(keyword: string, domain: string, country: string, apiKey: string): Promise<SeoResult> {
  const key = credential(apiKey, 'SerpApi');
  const host = hostname(domain);
  if (!/^[a-z]{2}$/i.test(country) || keyword.length > 200) throw Error('Use a two-letter country code and a keyword of up to 200 characters.');
  const query = new URL('https://serpapi.com/search.json');
  query.search = new URLSearchParams({api_key: key, engine: 'google', q: keyword, gl: country.toLowerCase(), hl: 'en'}).toString();
  const data = await (await providerFetch('SerpApi', query))!.json() as {error?: string; organic_results?: {link?: string; position?: number; title?: string}[]};
  if (data.error) throw Error('SerpApi did not complete the search. Check your search settings and account quota.');
  const organic = (data.organic_results ?? []).filter(item => typeof item.position === 'number' && typeof item.link === 'string');
  const match = organic.find(item => {
    try {
      const link = httpUrl(item.link!).hostname;
      return link === host || link.endsWith('.' + host);
    } catch { return false; }
  });
  return {...result(['Keyword: ' + keyword, 'Domain: ' + host, 'Market: ' + country.toUpperCase(), 'Organic results sampled: ' + organic.length, match ?
    'Position: ' + match.position + ' | ' + match.link : 'Position: outside sampled results', '', ...organic.map(item => item.position + '. ' + (item.title ?? '') + ' | ' + item.link)].join('\n')), rank: match?.position ?? null};
}

type Lighthouse = {lighthouseResult?: {finalDisplayedUrl?: string; runtimeError?: {code?: string}; categories?: {performance?: {score?: number | null}}; audits?: Record<string, {title?: string; displayValue?: string; score?: number | null}>}};

export async function speedTest(target: string, device: string, apiKey: string) {
  const url = publicUrl(target);
  const key = apiKey ? credential(apiKey, 'PageSpeed Insights') : '';
  const query = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  query.search = new URLSearchParams({url: url.href, strategy: device, category: 'performance', ...(key ? {key} : {})}).toString();
  let response: Response | null;
  try {
    response = await providerFetch('Google PageSpeed Insights', query, {}, false, 40000);
  } catch (error) {
    if (key || !(error instanceof ProviderQuotaError)) throw error;
    const start = performance.now();
    const {response: page, chain} = await fetchPublic(url.href);
    return result(['Google PageSpeed Insights quota reached. Add a key to run the Lighthouse performance test.',
      'Main response measured from this server', 'Page: ' + page.url, 'HTTP: ' + page.status,
      'Time to final response headers: ' + page.elapsedMs + ' ms',
      'Total request and download time, including ' + (chain.length - 1) + ' redirect(s): ' + Math.round(performance.now() - start) + ' ms',
      'Response body: ' + page.body.length + ' bytes'].join('\n'));
  }
  const {lighthouseResult: lighthouse} = await response!.json() as Lighthouse;
  if (!lighthouse || lighthouse.runtimeError) throw Error('Lighthouse could not measure this page. Verify it loads publicly and retry.');
  const score = lighthouse.categories?.performance?.score;
  return result(['Google PageSpeed Insights / Lighthouse lab data (' + device + ')', 'Page: ' + (lighthouse.finalDisplayedUrl ?? url.href),
    'Performance score: ' + (typeof score === 'number' ? Math.round(score * 100) + '/100' : 'unavailable'),
    ...['first-contentful-paint','largest-contentful-paint','speed-index','total-blocking-time','cumulative-layout-shift'].map(name => {
      const audit = lighthouse.audits?.[name];
      return (audit?.title ?? name) + ': ' + (audit?.displayValue ?? 'unavailable');
    })].join('\n'));
}

export async function coreVitals(target: string, device: string, apiKey: string) {
  const url = publicUrl(target);
  const key = credential(apiKey, 'Chrome UX Report');
  const endpoint = new URL('https://chromeuxreport.googleapis.com/v1/records:queryRecord');
  endpoint.searchParams.set('key', key);
  const vitals = [
    {id: 'largest_contentful_paint', name: 'LCP', unit: ' ms', good: 2500, poor: 4000},
    {id: 'interaction_to_next_paint', name: 'INP', unit: ' ms', good: 200, poor: 500},
    {id: 'cumulative_layout_shift', name: 'CLS', unit: '', good: 0.1, poor: 0.25}
  ];
  const query = async (target: {url: string} | {origin: string}) => {
    const reply = await providerFetch('Chrome UX Report', endpoint, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({...target, formFactor: device === 'mobile' ? 'PHONE' : 'DESKTOP', metrics: vitals.map(item => item.id)})}, true);
    return reply?.json() as Promise<{record?: {metrics?: Record<string,{percentiles?:{p75?: number | string}}>}} | undefined> | undefined;
  };
  let scope = 'page';
  let data = await query({url: url.href});
  if (!data?.record) {
    scope = 'origin';
    data = await query({origin: url.origin});
  }
  if (!data?.record) return result('Chrome UX Report has no eligible page or origin field data for this device.');
  const values = vitals.map(item => {
    const raw = data.record?.metrics?.[item.id]?.percentiles?.p75;
    const value = raw === undefined ? NaN : Number(raw);
    return {...item, value};
  });
  const assessment = values.some(item => Number.isFinite(item.value) && item.value > item.good) ? 'Needs improvement' :
    values.every(item => Number.isFinite(item.value)) ? 'Passes all three thresholds' : 'Insufficient data';
  return result(['Chrome UX Report | ' + scope + ' field data (' + device + ', p75)', 'Assessment: ' + assessment,
    ...values.map(item => item.name + ': ' + (Number.isFinite(item.value) ? item.value + item.unit + ' | ' +
      (item.value <= item.good ? 'Good' : item.value <= item.poor ? 'Needs improvement' : 'Poor') : 'unavailable'))].join('\n'));
}
