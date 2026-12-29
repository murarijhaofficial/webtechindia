export type SeoResult = {
  text: string;
  preview?: {
    kind: 'search' | 'social' | 'image';
    title: string;
    description?: string;
    url?: string;
    image?: string;
    mobile?: boolean;
  };
  rank?: number | null;
};

export const result = (text: string): SeoResult => ({text});
export const lines = (value: string) => value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
export const codepoints = (value: string) => Array.from(value).length;
export const words = (value: string) => value.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) ?? [];

export function httpUrl(value: string, base?: string) {
  const url = new URL(value, base);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw Error('Enter an HTTP or HTTPS URL without credentials.');
  }
  return url;
}

export function pairs(value: string, separator = '|') {
  return lines(value).map((line, index) => {
    const at = separator === ' ' ? line.search(/\s/) : line.indexOf(separator);
    if (at < 1 || !line.slice(at + 1).trim()) throw Error('Complete both values on line ' + (index + 1) + '.');
    return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
  });
}

export function readability(text: string) {
  const tokens = words(text);
  const sentences = Math.max(1, text.split(/[.!?]+(?=\s|$)|\n+/).filter(part => words(part).length).length);
  const syllables = tokens.reduce((sum, word) => {
    const base = word.length > 3 ? word.replace(/(?:[^laeiouy]e|[^aeiouy]es|[^aeiouy]ed)$/, '') : word;
    return sum + Math.max(1, base.match(/[aeiouy]+/g)?.length ?? 0);
  }, 0);
  if (!tokens.length) return 'No words found.';
  const length = tokens.length / sentences;
  const complexity = syllables / tokens.length;
  return [
    'Words: ' + tokens.length,
    'Sentences: ' + sentences,
    'Flesch Reading Ease: ' + (206.835 - 1.015 * length - 84.6 * complexity).toFixed(1),
    'Estimated US grade level: ' + Math.max(0, 0.39 * length + 11.8 * complexity - 15.59).toFixed(1),
    'Approximate English-language scores.'
  ].join('\n');
}

type Rule = {allow: boolean; path: string; line: number};

export function robots(source: string, target?: URL, crawler = 'Googlebot') {
  const groups: {agents: string[]; rules: Rule[]}[] = [];
  const issues: string[] = [];
  const sitemaps: string[] = [];
  let group: (typeof groups)[number] | undefined;
  let hasRules = false;
  source.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) return;
    const match = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    const where = 'Line ' + (index + 1) + ': ';
    if (!match) { issues.push(where + 'Invalid directive.'); return; }
    const [, key, value] = match;
    switch (key.toLowerCase()) {
      case 'user-agent':
        if (!/^(?:\*|[a-z_-]+)$/i.test(value)) { issues.push(where + 'Invalid user agent token.'); return; }
        if (!group || hasRules) {
          group = {agents: [], rules: []};
          groups.push(group);
          hasRules = false;
        }
        group.agents.push(value.toLowerCase());
        break;
      case 'allow':
      case 'disallow':
        if (!group) { issues.push(where + 'A rule needs a preceding User-agent.'); return; }
        hasRules = true;
        if (value && !value.startsWith('/')) { issues.push(where + 'Rule paths must start with /.'); return; }
        if (value) group.rules.push({allow: key.toLowerCase() === 'allow', path: value, line: index + 1});
        break;
      case 'sitemap':
        try { sitemaps.push(httpUrl(value).href); }
        catch { issues.push(where + 'Sitemap must be an absolute HTTP URL.'); }
        break;
      default:
        issues.push(where + 'Directive ignored by this parser: ' + key);
    }
  });
  if (!groups.length) issues.push('No crawler group found.');
  if (new TextEncoder().encode(source).length > 500 * 1024) issues.push('Robots.txt is larger than 500 KiB.');
  const agent = crawler.toLowerCase().trim();
  const matching = groups.filter(item => item.agents.includes(agent));
  const candidateGroups = matching.length ? matching : groups.filter(item => item.agents.includes('*'));
  const normalizePath = (path: string) => path
    .replace(/[^\x00-\x7F]+/gu, part => encodeURI(part))
    .replace(/%[0-9a-f]{2}/gi, part => {
      const character = String.fromCharCode(parseInt(part.slice(1), 16));
      return /[a-z0-9._~-]/i.test(character) ? character : part.toUpperCase();
    });
  const location = target && normalizePath(target.pathname + target.search);
  const matches = location ? candidateGroups.flatMap(item => item.rules).map(rule => {
    const path = normalizePath(rule.path);
    const anchored = path.endsWith('$');
    // Bound matching cost even for long public robots files with pathological wildcard rules.
    const parts = (anchored ? path.slice(0, -1) : path).split('*');
    let offset = parts[0].length;
    let matched = location.startsWith(parts[0]);
    const last = parts.length - 1;
    const suffixStart = anchored && last > 0 ? location.length - parts[last].length : location.length;
    if (anchored && last > 0) matched &&= location.endsWith(parts[last]) && offset <= suffixStart;
    for (const part of parts.slice(1, anchored && last > 0 ? -1 : undefined)) {
      const found = location.indexOf(part, offset);
      if (found < 0 || found + part.length > suffixStart) { matched = false; break; }
      offset = found + part.length;
    }
    if (anchored && last === 0) matched &&= location === path.slice(0, -1);
    return {...rule, matched, specificity: path.replace(/%[0-9A-F]{2}/g, '_').replace(/[*$]/g, '').length};
  }).filter(rule => rule.matched) : [];
  matches.sort((a, b) => b.specificity - a.specificity || Number(b.allow) - Number(a.allow));
  const rule = matches[0];
  return {issues, groups: groups.length, sitemaps, allowed: !rule || rule.allow, rule};
}

export function csv(rows: string[][]) {
  return rows.map(row => row.map(cell => {
    const value = /^[=+\-@\t\r]/.test(cell) ? "'" + cell : cell;
    return '"' + value.replace(/"/g, '""') + '"';
  }).join(',')).join('\r\n');
}
