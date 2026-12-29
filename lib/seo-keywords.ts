import {lines, result, words} from './seo-shared.ts';

export const keywordSlugs = [
  'keyword-extraction-tool', 'related-keyword-generator', 'long-tail-keyword-generator',
  'keyword-density-checker', 'keyword-frequency-checker', 'keyword-clustering-tool',
  'keyword-combination-generator', 'question-based-keyword-generator',
  'search-intent-classifier', 'keyword-competition-estimator'
] as const;

type KeywordSlug = typeof keywordSlugs[number];
const stopWords = new Set('a an and are as at be been but by could for from had has have i if in into is it its may more of on or our so than that the their them then there these they this those to up was we were what when where which who why will with would you your'.split(' '));
const maxInput = 250_000;
const maxRows = 20;

const tokens = (value: string) => words(value.normalize('NFKC').replaceAll('’', "'"));
const segments = (value: string) => value.split(/[.!?;\r\n]+/u).map(tokens);
const phrase = (value: string) => {
  const parts = tokens(value);
  if (!parts.length || parts.length > 30) throw Error('Enter a keyword or phrase of 1 to 30 words.');
  return parts.join(' ');
};

function countPhrases(parts: string[][]) {
  const counts = new Map<string, number>();
  for (const segment of parts) {
    for (let i = 0; i < segment.length; i++) {
      if (stopWords.has(segment[i])) continue;
      for (let size = 1; size <= 3 && i + size <= segment.length; size++) {
        if (stopWords.has(segment[i + size - 1])) continue;
        const candidate = segment.slice(i, i + size).join(' ');
        counts.set(candidate, (counts.get(candidate) ?? 0) + 1);
      }
    }
  }
  return counts;
}

function occurrences(parts: string[][], target: string) {
  const query = target.split(' ');
  let count = 0;
  for (const segment of parts) {
    for (let i = 0; i + query.length <= segment.length; i++) {
      if (query.every((word, position) => word === segment[i + position])) count++;
    }
  }
  return count;
}

function documents(value: string) {
  const supplied = value.trim().split(/\r?\n\s*\r?\n/u);
  const unique = new Map<string, string[][]>();
  for (const document of supplied) {
    const parts = segments(document).filter(part => part.length);
    if (parts.length) unique.set(parts.map(part => part.join(' ')).join('\n'), parts);
  }
  if (unique.size > 40) throw Error('Use up to 40 distinct documents, separated by blank lines.');
  return [...unique.values()];
}

const percentage = (count: number, total: number) => (100 * count / total).toFixed(2) + '%';
const terms = (value: string, max: number) => {
  const entries = [...new Set(lines(value).map(phrase))];
  if (!entries.length || entries.length > max) throw Error('Enter 1 to ' + max + ' distinct phrases, one per line.');
  return entries;
};

function cluster(value: string) {
  const groups: { phrases: string[]; representative: Set<string> }[] = [];
  for (const keyword of terms(value, 200)) {
    const filtered = tokens(keyword).filter(word => !stopWords.has(word));
    const comparison = new Set(filtered.length ? filtered : tokens(keyword));
    let bestGroup: typeof groups[number] | undefined;
    let bestScore = 0;
    for (const group of groups) {
      const common = [...comparison].filter(word => group.representative.has(word)).length;
      const similarity = common / (comparison.size + group.representative.size - common);
      if (similarity >= 0.5 && similarity > bestScore) {
        bestScore = similarity;
        bestGroup = group;
      }
    }
    if (bestGroup) bestGroup.phrases.push(keyword);
    else groups.push({phrases: [keyword], representative: comparison});
  }
  return ['Groups use Jaccard token overlap of at least 0.50 against each group’s first phrase.',
    ...groups.map(group => group.phrases.join(' | '))];
}

const intentRules = [
  ['Transactional', /\b(buy|order|book|hire|subscribe|purchase|download|shop)\b/u],
  ['Commercial investigation', /\b(best|compare|comparison|reviews?|alternatives?|pricing|vs|versus)\b/u],
  ['Navigational', /\b(login|log in|sign in|official site|homepage)\b/u],
  ['Informational', /\b(how|what|where|why|when|who|guides?|tutorials?|examples?)\b/u],
] as const;

export function runKeywordTool(slug: string, values: string[]) {
  if (!keywordSlugs.includes(slug as KeywordSlug)) return undefined;
  if (values.some(value => value.length > maxInput)) throw Error('Use at most 250,000 characters per input.');
  const [first = '', second = ''] = values;
  let rows: string[];
  switch (slug as KeywordSlug) {
    case 'keyword-extraction-tool': {
      const corpus = documents(first);
      if (!corpus.length) throw Error('Enter text containing words.');
      const maps = corpus.map(countPhrases);
      const frequency = new Map<string, number>();
      for (const map of maps) {
        for (const term of map.keys()) frequency.set(term, (frequency.get(term) ?? 0) + 1);
      }
      const wordCount = corpus[0].flat().length;
      const ranked = [...maps[0]].map(([term, count]) => ({
        term, count, weight: count / wordCount * (1 + Math.log((1 + corpus.length) / (1 + frequency.get(term)!)))
      })).sort((a, b) => b.weight - a.weight || a.term.localeCompare(b.term)).slice(0, maxRows);
      rows = [corpus.length === 1 ? 'Phrase frequency in one document.' : 'TF-IDF for the first document across ' + corpus.length + ' supplied documents.',
        ...ranked.map(({term, count, weight}) => term + ' | ' + count + ' matches | weight ' + weight.toPrecision(4))];
      if (!ranked.length) rows.push('No candidate phrases after filtering common English words.');
      break;
    }
    case 'related-keyword-generator': {
      const target = phrase(first);
      const selected = segments(second).filter(part => occurrences([part], target));
      if (!selected.length) return result('No occurrences in the supplied text. Add source text containing the target phrase.');
      const related = [...countPhrases(selected)].filter(([term]) => !(' ' + term + ' ').includes(' ' + target + ' '))
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, maxRows);
      rows = ['Co-occurring phrases in ' + selected.length + ' source segment(s).',
        ...related.map(([term, count]) => term + ' | ' + count + ' matches')];
      if (!related.length) rows.push('No other candidate phrases were found.');
      break;
    }
    case 'long-tail-keyword-generator': {
      const seed = phrase(first);
      const modifiers = second.trim() ? terms(second, 50) : ['for beginners', 'for small businesses', 'step by step guide', 'best practices', 'common mistakes'];
      rows = modifiers.map(modifier => seed + ' ' + modifier).filter(candidate => tokens(candidate).length >= 3);
      if (!rows.length) throw Error('Supply longer modifiers to create phrases of at least three words.');
      break;
    }
    case 'keyword-density-checker': {
      const target = phrase(second);
      const parts = segments(first);
      const total = parts.flat().length;
      if (!total) throw Error('Enter source text containing words.');
      const count = occurrences(parts, target);
      rows = [target + ' | ' + count + ' exact phrase starts', total + ' total words',
        'Density: ' + percentage(count, total) + ' (phrase starts divided by total words). Overlapping matches are included.'];
      break;
    }
    case 'keyword-frequency-checker': {
      const parts = segments(first);
      if (!parts.some(part => part.length)) throw Error('Enter source text containing words.');
      const frequencies = second.trim() ? terms(second, 100).map(term => [term, occurrences(parts, term)] as const)
        : [...countPhrases(parts)].filter(([term]) => !term.includes(' ')).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, maxRows);
      rows = frequencies.map(([term, count]) => term + ' | ' + count);
      if (!rows.length) rows.push('No words remain after filtering common English words.');
      break;
    }
    case 'keyword-clustering-tool':
      rows = cluster(first);
      break;
    case 'keyword-combination-generator': {
      const seeds = terms(first, 50);
      const modifiers = terms(second, 50);
      if (seeds.length * modifiers.length > 500) throw Error('Reduce the two lists to at most 500 combinations.');
      rows = [...new Set(seeds.flatMap(seed => modifiers.map(modifier => seed + ' ' + modifier)))];
      break;
    }
    case 'question-based-keyword-generator': {
      const seed = phrase(first);
      rows = ['What should I know about ' + seed + '?', 'How do I get started with ' + seed + '?',
        'What does ' + seed + ' cost?', 'What are common mistakes with ' + seed + '?',
        'How do I compare options for ' + seed + '?'];
      break;
    }
    case 'search-intent-classifier':
      rows = terms(first, 100).map(term => {
        const matches = intentRules.flatMap(([label, pattern]) => pattern.test(term) ? [label] : []);
        return term + ' | ' + (matches.length > 1 ? 'Mixed (' + matches.join(', ') + ')' : matches[0] ?? 'Undetermined');
      });
      break;
    case 'keyword-competition-estimator': {
      const target = phrase(first);
      const corpus = documents(second);
      if (corpus.length < 2) return result('Insufficient data. Supply at least two distinct documents separated by blank lines.');
      const matches = corpus.filter(parts => occurrences(parts, target)).length;
      rows = ['Exact phrase: ' + target, 'Observed in ' + matches + ' of ' + corpus.length + ' distinct supplied documents.',
        'Corpus prevalence: ' + percentage(matches, corpus.length),
        'This measures phrase prevalence in your supplied sample. Google search competition, search volume and CPC are unavailable.'];
      break;
    }
  }
  return result(rows.join('\n'));
}
