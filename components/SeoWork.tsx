'use client';

import {useEffect, useState, type FormEvent} from 'react';
import {Copy, Download, RefreshCw} from 'lucide-react';
import type {SeoTool, SeoField} from '@/lib/seo-catalog';
import type {SeoResult} from '@/lib/seo-shared';

type RankSnapshot = {date: string; keyword: string; domain: string; country: string; rank: number | null};
const citationKey = 'wti-seo-citations-v1';
const rankKey = 'wti-seo-ranks-v1';
const defaults = (tool: SeoTool) => tool.fields.map(field => field.options?.[0] ?? '');
const isHtmlField = (tool: SeoTool) => tool.mode === 'page' && tool.fields[1]?.type === 'textarea';

function loadHistory(): RankSnapshot[] {
  const data: unknown = JSON.parse(localStorage.getItem(rankKey) ?? '[]');
  if (!Array.isArray(data)) return [];
  return data.filter(item => item && typeof item.date === 'string' && typeof item.keyword === 'string'
    && typeof item.domain === 'string' && typeof item.country === 'string' && (item.rank === null || typeof item.rank === 'number')).slice(0, 100);
}

function InputField({field, value, disabled, onChange, onFile}: {
  field: SeoField; value: string; disabled: boolean; onChange: (value: string) => void; onFile: (file?: File) => void;
}) {
  const label = field.label + (field.optional ? ' (optional)' : '');
  if (field.type === 'file') return <label className="field">{label}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/bmp"
    disabled={disabled} onChange={event => onFile(event.target.files?.[0])}/></label>;
  if (field.options) return <label className="field">{label}<select value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
    {field.options.map(option => <option key={option}>{option}</option>)}
  </select></label>;
  if (field.type === 'textarea') return <label className="field">{label}<textarea value={value} placeholder={field.placeholder}
    maxLength={250000} disabled={disabled} required={!field.optional} onChange={event => onChange(event.target.value)}/></label>;
  return <label className="field">{label}<input value={value} placeholder={field.placeholder}
    type={field.type ?? 'text'} step={field.type === 'number' ? 'any' : undefined} disabled={disabled} maxLength={4096}
    required={!field.optional} onChange={event => onChange(event.target.value)}/></label>;
}

async function callTool(slug: string, values: string[]) {
  const response = await fetch('/api/seo', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({slug, values})});
  const data = await response.json();
  if (!response.ok) throw Error(data.error ?? 'The request failed.');
  return data as SeoResult;
}

function canvas(width: number, height: number) {
  const node = document.createElement('canvas');
  node.width = width;
  node.height = height;
  const context = node.getContext('2d');
  if (!context) throw Error('Image processing is unavailable in this browser.');
  return {node, context};
}

async function resizeImage(file: File, preset: string) {
  if (!['image/jpeg','image/png','image/webp','image/gif','image/bmp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
    throw Error('Choose a supported image up to 20 MB.');
  }
  const size = /(\d+)×(\d+)$/.exec(preset);
  if (!size) throw Error('Choose a social image size.');
  const [width, height] = size.slice(1).map(Number);
  const source = await createImageBitmap(file);
  try {
    if (source.width * source.height > 40_000_000) throw Error('Choose an image up to 40 megapixels.');
    const {node, context} = canvas(width, height);
    const scale = Math.max(width / source.width, height / source.height);
    const w = source.width * scale;
    const h = source.height * scale;
    context.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
    return node.toDataURL('image/png');
  } finally {
    source.close();
  }
}

function textLines(context: CanvasRenderingContext2D, text: string, width: number, maxLines: number) {
  const output: string[] = [];
  let line = '';
  let clipped = false;
  for (const character of Array.from(text.replace(/\s+/g, ' ').trim())) {
    if (context.measureText(line + character).width > width) {
      const lastSpace = line.lastIndexOf(' ');
      output.push(lastSpace > 0 ? line.slice(0, lastSpace) : line);
      if (output.length === maxLines) { clipped = true; break; }
      line = (lastSpace > 0 ? line.slice(lastSpace + 1) + character : character).trimStart();
    } else line += character;
  }
  if (!clipped && line) output.push(line);
  if (clipped) {
    const last = output.length - 1;
    while (output[last] && context.measureText(output[last] + '…').width > width) output[last] = output[last].slice(0,-1);
    output[last] += '…';
  }
  return output;
}

function drawSocial(values: string[]) {
  const [title, description, brand, color] = values;
  if (color && !/^#[0-9a-f]{6}$/i.test(color)) throw Error('Enter a six-digit hex color, such as #172554.');
  const {node, context} = canvas(1200, 630);
  const background = color || '#172554';
  const rgb = background.slice(1).match(/../g)!.map(component => parseInt(component, 16) / 255)
    .map(value => value <= 0.04045 ? value/12.92 : ((value + 0.055)/1.055) ** 2.4);
  const foreground = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 > 0.179 ? '#111827' : '#fff';
  context.fillStyle = background;
  context.fillRect(0, 0, 1200, 630);
  context.fillStyle = foreground;
  context.globalAlpha = 0.3;
  context.fillRect(76, 74, 84, 6);
  context.globalAlpha = 1;
  context.font = '700 64px system-ui, sans-serif';
  const titleLines = textLines(context, title, 1048, 3);
  titleLines.forEach((line, index) => context.fillText(line, 76, 177 + index * 72));
  context.font = '400 32px system-ui, sans-serif';
  textLines(context, description, 1048, 3).forEach((line, index) => context.fillText(line, 76, 180 + titleLines.length * 72 + index * 42));
  if (brand) {
    context.font = '600 26px system-ui, sans-serif';
    context.fillText(textLines(context, brand, 1048, 1)[0] ?? '', 76, 555);
  }
  return node.toDataURL('image/png');
}

function Preview({preview, image}: {preview: NonNullable<SeoResult['preview']>; image: string}) {
  const [remote, setRemote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => { if (remote) URL.revokeObjectURL(remote); }, [remote]);
  if (preview.kind === 'image') return image ? <img className="image-preview seo-generated-image" src={image} alt={preview.title}/> : null;

  async function loadImage(url: string) {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/seo', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({slug: 'seo-preview-image', values: [url]})});
      if (!response.ok) throw Error('Could not load the preview image.');
      setRemote(URL.createObjectURL(await response.blob()));
    } catch (error) { setError(error instanceof Error ? error.message : 'Image request failed.'); }
    finally { setLoading(false); }
  }

  return <div className={'seo-preview seo-preview-' + preview.kind + (preview.mobile ? ' seo-preview-mobile' : '')}>
    {remote && <img src={remote} alt="Open Graph image"/>}
    {preview.image && !remote && <button className="button secondary small" type="button" onClick={() => loadImage(preview.image!)} disabled={loading}>{loading ? 'Loading image…' : 'Load preview image'}</button>}
    {error && <p role="alert">{error}</p>}
    {preview.url && <small>{preview.url}</small>}
    <strong>{preview.title}</strong>
    {preview.description && <p>{preview.description}</p>}
  </div>;
}

export default function SeoWork({tool}: {tool: SeoTool}) {
  const [values, setValues] = useState(() => defaults(tool));
  const [file, setFile] = useState<File>();
  const [output, setOutput] = useState<SeoResult>();
  const [image, setImage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [history, setHistory] = useState<RankSnapshot[]>([]);
  const [runCount, setRunCount] = useState(0);
  const [formKey, setFormKey] = useState(0);
  const tracker = tool.slug === 'keyword-position-tracker';
  const ranking = tracker || tool.slug === 'serp-rank-checker';
  const vitals = tool.slug === 'core-web-vitals-checker';
  const query = ranking && values[0].trim() ? new URLSearchParams({q: values[0].trim(), gl: values[2].toLowerCase(), hl: 'en'}) : null;
  const citations = tool.slug === 'local-business-citation-tracker';

  useEffect(() => {
    try {
      if (tracker) setHistory(loadHistory());
      if (citations) setValues([localStorage.getItem(citationKey) ?? '']);
    } catch {
      if (tracker || citations) setNotice('Browser storage is unavailable.');
    }
  }, [tracker, citations]);

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    setOutput(undefined);
    setImage('');
    const clean = values.map((value, index) => tool.fields[index].type === 'textarea' ? value : value.trim());
    try {
      let data: SeoResult;
      if (tool.mode === 'image') {
        if (!file) throw Error('Choose an image first.');
        setImage(await resizeImage(file, clean[1]));
        data = {text: clean[1] + ' | PNG. Center-cropped to fill the selected size.', preview: {kind: 'image', title: 'Resized social image'}};
      } else if (tool.mode === 'local') {
        const {runLocal} = await import('@/lib/seo-local');
        data = runLocal(tool, clean);
        if (tool.slug === 'social-card-generator') setImage(drawSocial(clean));
        if (tool.slug === 'google-review-qr-code-generator') {
          const {toDataURL} = await import('qrcode');
          setImage(await toDataURL(data.text, {width: 500, margin: 4, errorCorrectionLevel: 'M'}));
        }
      } else if (isHtmlField(tool) && clean[1]) {
        const {inspectPage, pageAnalysis} = await import('@/lib/seo-page');
        const page = inspectPage(values[1], {url: clean[0] || undefined, keyword: clean[2]});
        data = pageAnalysis(tool.slug, page);
      } else {
        data = await callTool(tool.slug, values);
      }

      if (citations) {
        try {
          localStorage.setItem(citationKey, values[0]);
          setNotice('Citations saved in this browser.');
        } catch { setNotice('Browser storage is unavailable. Download the CSV to keep your citations.'); }
      }
      if (tracker && data.rank !== undefined) {
        const snapshot = {date: new Date().toISOString(), keyword: clean[0], domain: clean[1].toLowerCase(), country: clean[2].toUpperCase(), rank: data.rank};
        let next = [snapshot, ...history].slice(0, 100);
        try {
          next = [snapshot, ...loadHistory()].slice(0, 100);
          localStorage.setItem(rankKey, JSON.stringify(next));
          setNotice('Ranking snapshot saved in this browser.');
        } catch { setNotice('Browser storage is unavailable. This snapshot is available until you leave this page.'); }
        setHistory(next);
      }
      setRunCount(count => count + 1);
      setOutput(data);
      if (!data.text && !data.preview) setNotice('The input produced an empty result.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to process the input.');
    } finally { setBusy(false); }
  }

  function download() {
    if (!output) return;
    const link = document.createElement('a');
    const text = output.text;
    const objectUrl = image || URL.createObjectURL(new Blob([text], {type: 'text/plain;charset=utf-8'}));
    link.href = objectUrl;
    const basename = tool.slug === 'xml-sitemap-generator' ? 'sitemap' : tool.slug === 'robots-txt-generator' ? 'robots' : tool.slug;
    link.download = basename + '.' + (image ? 'png' : tool.extension ?? 'txt');
    link.click();
    if (!image) setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  return <div className="form-grid">
    <form key={formKey} className="form-grid" onSubmit={run}>
      {tool.fields.map((field, index) => <InputField key={field.id} field={field} value={values[index]} disabled={busy}
        onFile={setFile} onChange={value => setValues(previous => previous.map((item, i) => i === index ? value : item))}/>)}
      {isHtmlField(tool) && <small>Pasted HTML is analyzed in your browser. Leave it empty to fetch the public URL.</small>}
      {ranking && <small>Paste organic result links in order, one per line. To start at a specific rank, put the position before the URL.
        {query && <> <a className="text-link" href={'https://www.google.com/search?' + query.toString()} target="_blank" rel="noreferrer">Open Google search</a></>}
      </small>}
      {vitals && <small>Leave the p75 fields empty for a public field-data lookup, or enter the values shown under real-user experience in
        {' '}<a className="text-link" href="https://pagespeed.web.dev/" target="_blank" rel="noreferrer">PageSpeed Insights</a>.
      </small>}
      {tool.mode === 'image' && <small>Images are center-cropped to fill the selected size. Animated files export as a still image.</small>}
      <div className="controls">
        <button className="button primary" type="submit" disabled={busy}>{busy ? 'Working…' : tool.action}</button>
        <button className="button secondary" type="button" disabled={busy} onClick={() => {
          setValues(defaults(tool)); setFile(undefined); setOutput(undefined); setImage(''); setError(''); setNotice(''); setFormKey(key => key + 1);
        }}><RefreshCw size={15}/> Clear</button>
      </div>
    </form>
    {error && <div role="alert" className="error">{error}</div>}
    {notice && <div role="status" className="notice">{notice}</div>}
    {output && <>
      {output.preview && <Preview key={runCount} preview={output.preview} image={image}/>}
      <div className="field"><label htmlFor="seo-result">Result</label><textarea id="seo-result" className="output" readOnly value={output.text}/></div>
      <div className="controls">
        <button className="button secondary" type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(output.text); setNotice('Copied to clipboard.'); }
          catch { setNotice('Clipboard unavailable. Select and copy the result manually.'); }
        }}><Copy size={15}/> Copy</button>
        <button className="button secondary" type="button" onClick={download}><Download size={15}/> {image ? 'Download PNG' : 'Download'}</button>
      </div>
    </>}
    {tracker && history.length > 0 && <section className="seo-history">
      <h3>Ranking history</h3>
      <div style={{overflowX:'auto'}}><table className="invoice-table">
        <thead><tr><th>Date</th><th>Keyword</th><th>Domain</th><th>Market</th><th>Position</th></tr></thead>
        <tbody>{history.map((entry, index) => <tr key={entry.date + '-' + index}><td>{entry.date.slice(0,10)}</td><td>{entry.keyword}</td>
          <td>{entry.domain}</td><td>{entry.country}</td><td>{entry.rank ?? 'Outside sample'}</td></tr>)}</tbody>
      </table></div>
    </section>}
  </div>;
}
