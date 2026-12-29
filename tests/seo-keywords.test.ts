import test from 'node:test';
import assert from 'node:assert/strict';
import {seoToolBySlug} from '../lib/seo-catalog.ts';
import {runLocal} from '../lib/seo-local.ts';
import {keywordSlugs} from '../lib/seo-keywords.ts';

const cases = [
  [['Roof repair roof repair.\n\nRoof repair and roof cleaning.'], /TF-IDF.*2 supplied documents[\s\S]+roof repair \| 2 matches/],
  [['roof repair', 'Roof repair needs timber. Tile grout lasts.'], /timber \| 1 matches/],
  [['roof repair', 'in Pune'], /^roof repair in pune$/],
  [['A café. Cafe\u0301 and café.', 'CAFÉ'], /Density: 60\.00%/],
  [['Red red. Red paint.', 'red red\nred paint\nblue'], /^red red \| 1\nred paint \| 1\nblue \| 0$/],
  [['wood floor repair\nrepair wood floor\ntile installation'], /wood floor repair \| repair wood floor\ntile installation/],
  [['roof repair\nroof replacement', 'in Pune\nin Kochi'], /^roof repair in pune\nroof repair in kochi\nroof replacement in pune\nroof replacement in kochi$/],
  [['rainwater harvesting'], /How do I get started with rainwater harvesting\?/],
  [['buy roof tiles\nbest roof tiles\nroof tiles\nbest buy solar panels'], /buy roof tiles \| Transactional[\s\S]+best roof tiles \| Commercial investigation[\s\S]+roof tiles \| Undetermined[\s\S]+Mixed/],
  [['roof repair', 'Roof repair ideas.\n\nRoof repair ideas.\n\nTile installation details.'], /Observed in 1 of 2 distinct supplied documents[\s\S]+Corpus prevalence: 50\.00%/],
] as const;

for (const [index, slug] of keywordSlugs.entries()) {
  test(slug + ' processes its registered inputs, rejects invalid phrases and bounds the workload', () => {
    const tool = seoToolBySlug[slug]!;
    const [input, output] = cases[index];
    assert.equal(tool.mode, 'local');
    assert.equal(tool.fields.length, input.length);
    assert.match(runLocal(tool, [...input]).text, output);
    assert.throws(() => runLocal(tool, ['x'.repeat(250_001), ...input.slice(1)]), /250,000/);
    assert.throws(() => runLocal(tool, input.map(() => '')), /enter/i);
    assert.throws(() => runLocal(tool, input.map(() => '! 😀 ?')), /enter/i);
  });
}

test('keyword analysis preserves document boundaries and reports insufficient samples', () => {
  const density = seoToolBySlug['keyword-density-checker']!;
  const competition = seoToolBySlug['keyword-competition-estimator']!;
  const combinations = seoToolBySlug['keyword-combination-generator']!;
  assert.match(runLocal(density, ['roof. Repair roof repair', 'roof repair']).text, /1 exact phrase starts/);
  assert.match(runLocal(competition, ['roof repair', 'roof repair\n\nRoof Repair']).text, /Insufficient data/);
  const list = Array.from({length: 23}, (_, i) => 'phrase ' + i).join('\n');
  assert.throws(() => runLocal(combinations, [list,list]), /500 combinations/);
});

test('character counter distinguishes graphemes, code points and bytes', () => {
  const tool = seoToolBySlug['character-counter']!;
  const text = runLocal(tool, ['e\u0301 👩‍💻']).text;
  assert.equal(text, 'Grapheme clusters: 3\nUnicode code points: 6\nWhitespace code points: 1\nUTF-8 bytes: 15');
  assert.throws(() => runLocal(tool, ['']), /enter/i);
  assert.throws(() => runLocal(tool, ['x'.repeat(250_001)]), /250,000/);
});
