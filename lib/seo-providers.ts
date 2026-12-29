import {domainToASCII} from 'node:url';
import {parse as parseDomain} from 'tldts';
import {fetchPublic, publicUrl, responseText} from './seo-http.ts';
import {result} from './seo-shared.ts';
import {manualVitals, pageSpeedVitals, type PageSpeedFieldData} from './seo-vitals.ts';

export function hostname(value: string, dns = false) {
  const raw = value.endsWith('.') ? value.slice(0,-1) : value;
  const name = domainToASCII(raw).toLowerCase();
  const label = dns ? /^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)$/ : /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)$/;
  if (!name || name.length > 253 || !name.includes('.') || !name.split('.').every(part => label.test(part)) || !/[a-z]/.test(name.split('.').at(-1) ?? '')) {
    throw Error('Enter a valid hostname, such as example.com.');
  }
  return name;
}

async function providerFetch(provider: string, url: URL | string, init: RequestInit = {}, timeout = 12000) {
  let response: Response;
  try {
    response = await fetch(url, {...init, redirect: 'error', cache: init.cache ?? 'no-store', signal: AbortSignal.timeout(timeout)});
  } catch {
    throw Error(provider + ' could not be reached within the request limit. Try again shortly.');
  }
  if (response.status === 429) throw Error(provider + ' reached its public request limit. Try again later.');
  if (!response.ok) throw Error(provider + ' returned HTTP ' + response.status + '. Check the input and try again.');
  return response;
}

export async function lookupDns(name: string, type: string) {
  const query = new URL('https://dns.google/resolve');
  query.search = new URLSearchParams({name: hostname(name, true), type, edns_client_subnet: '0.0.0.0/0'}).toString();
  const data = await (await providerFetch('Google Public DNS', query)).json() as {Status: number; Answer?: unknown[]; Authority?: unknown[]; AD?: boolean};
  return result(JSON.stringify({resolver: 'Google Public DNS', status: data.Status, description: ({0:'NOERROR',1:'FORMERR',2:'SERVFAIL',3:'NXDOMAIN',4:'NOTIMP',5:'REFUSED'} as Record<number,string>)[data.Status] ?? 'Other DNS response', dnssecAuthenticated: data.AD ?? false,
    answers: data.Answer ?? [], ...(data.Authority ? {authority: data.Authority} : {})}, null, 2));
}

type Rdap = {ldhName?: string; unicodeName?: string; status?: string[]; events?: {eventAction?: string; eventDate?: string}[]; nameservers?: {ldhName?: string}[]; entities?: {handle?: string; roles?: string[]; publicIds?: unknown[]}[]; errorCode?: number};

export async function registration(slug: string, value: string) {
  const domain = hostname(value);
  const parsed = parseDomain(domain);
  if (parsed.domain !== domain || !parsed.isIcann) throw Error('Enter a registrable domain such as example.com.');
  const registry = await (await providerFetch('IANA RDAP bootstrap', 'https://data.iana.org/rdap/dns.json', {cache: 'force-cache', next: {revalidate: 86400}})).json() as {services: [string[],string[]][]};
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


type PageSpeedData = PageSpeedFieldData & {
  lighthouseResult?: {
    finalDisplayedUrl?: string;
    runtimeError?: {code?: string};
    categories?: {performance?: {score?: number | null}};
    audits?: Record<string, {title?: string; displayValue?: string}>;
  };
};

async function pageSpeed(url: URL, device: string): Promise<PageSpeedData> {
  const query = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  query.search = new URLSearchParams({url: url.href, strategy: device, category: 'performance'}).toString();
  return (await providerFetch('Google PageSpeed Insights', query, {}, 38000)).json();
}

export async function speedTest(target: string, device: string) {
  const url = publicUrl(target);
  let note = 'The public PageSpeed Insights check did not return Lighthouse measurements.';
  try {
    const {lighthouseResult: lighthouse} = await pageSpeed(url, device);
    const score = lighthouse?.categories?.performance?.score;
    if (lighthouse && !lighthouse.runtimeError && typeof score === 'number') {
      return result(['Google PageSpeed Insights / Lighthouse lab data (' + device + ')', 'Page: ' + (lighthouse.finalDisplayedUrl ?? url.href),
        'Performance score: ' + Math.round(score * 100) + '/100',
        ...['first-contentful-paint','largest-contentful-paint','speed-index','total-blocking-time','cumulative-layout-shift'].map(name => {
          const audit = lighthouse.audits?.[name];
          return (audit?.title ?? name) + ': ' + (audit?.displayValue ?? 'unavailable');
        })].join('\n'));
    }
  } catch (error) {
    if (error instanceof Error) note = error.message;
  }
  const start = performance.now();
  const {response: page, chain} = await fetchPublic(url.href);
  return result([note, 'Main response measured from this server', 'Page: ' + page.url, 'HTTP: ' + page.status,
    'Time to final response headers: ' + page.elapsedMs + ' ms',
    'Total request and download time, including ' + (chain.length - 1) + ' redirect(s): ' + Math.round(performance.now() - start) + ' ms',
    'Response body: ' + page.body.length + ' bytes'].join('\n'));
}

export async function coreVitals(target: string, device: string, measurements: string[]) {
  const url = publicUrl(target);
  if (measurements.some(value => value.trim())) return manualVitals(url.href, device, measurements);
  try {
    const metrics = pageSpeedVitals(await pageSpeed(url, device), device);
    if (metrics) return metrics;
    return result('The public PageSpeed response contains no field metrics for this page or origin. Open PageSpeed Insights to look up p75 field measurements and enter them here.');
  } catch (error) {
    const note = error instanceof Error ? error.message : 'Public field data is unavailable.';
    return result(note + '\nOpen PageSpeed Insights to look up p75 field measurements and enter them here.');
  }
}
