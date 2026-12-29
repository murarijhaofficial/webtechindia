import {httpUrl, lines, result} from './seo-shared.ts';

function resultUrl(value: string) {
  const url = httpUrl(value);
  if (url.hostname === 'www.google.com' && url.pathname === '/url') {
    const destination = url.searchParams.get('q') ?? url.searchParams.get('url');
    if (destination) return httpUrl(destination);
  }
  return url;
}

export function searchRank(keyword: string, domain: string, market: string, source: string) {
  const input = httpUrl('https://' + domain);
  if (input.pathname !== '/' || input.search || input.hash || input.port || !input.hostname.includes('.')) {
    throw Error('Enter a domain such as example.com.');
  }
  const host = input.hostname.replace(/\.$/, '');
  const sample = lines(source);
  if (!sample.length || sample.length > 100) throw Error('Paste between 1 and 100 organic result URLs.');
  let previousPosition = 0;
  const results = sample.map((line, index) => {
    const match = /^(?:(\d+)[.)]?\s+)?(https?:\/\/\S+)$/i.exec(line);
    if (!match) throw Error('Enter one HTTP or HTTPS result URL on line ' + (index + 1) + '.');
    const position = match[1] ? Number(match[1]) : previousPosition + 1;
    if (!Number.isSafeInteger(position) || position <= previousPosition) throw Error('Organic positions must be in increasing order.');
    previousPosition = position;
    return {position, url: resultUrl(match[2])};
  });
  const match = results.find(({url}) => {
    const candidate = url.hostname.replace(/\.$/, '');
    return candidate === host || candidate.endsWith('.' + host);
  });
  return {
    ...result([
      'Keyword: ' + keyword, 'Domain: ' + host, 'Market: ' + market, 'Source: supplied organic results (' + results.length + ' URLs)',
      match ? 'Position: ' + match.position + ' | ' + match.url.href : 'Position: outside supplied results',
      '', ...results.map(({position, url}) => position + '. ' + url.href)
    ].join('\n')),
    rank: match?.position ?? null
  };
}
