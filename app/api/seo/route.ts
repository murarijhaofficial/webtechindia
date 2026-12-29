import {NextResponse} from 'next/server';
import {seoToolBySlug} from '@/lib/seo-catalog';
import {fetchPublic} from '@/lib/seo-http';
import {runRemote} from '@/lib/seo-server';

export const runtime = 'nodejs';
export const maxDuration = 60;
const maxBytes = 1_200_000;
let active = 0;

class InputError extends Error {}

async function requestData(request: Request) {
  if (Number(request.headers.get('content-length')) > maxBytes) throw new InputError('Input is too large.');
  const reader = request.body?.getReader();
  if (!reader) throw new InputError('Enter the tool inputs.');
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        throw new InputError('Input is too large.');
      }
      text += decoder.decode(value, {stream: true});
    }
    text += decoder.decode();
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') throw new InputError('Enter the tool inputs.');
    return parsed as {slug?: unknown; values?: unknown};
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json') || request.headers.get('sec-fetch-site') === 'cross-site') {
    return NextResponse.json({error: 'Send this request from the tool page.'}, {status: 415});
  }
  if (active >= 12) return NextResponse.json({error: 'The tools are busy. Try again in a moment.'}, {status: 429});
  active++;
  try {
    const {slug, values} = await requestData(request);
    if (slug === 'seo-preview-image' && Array.isArray(values) && values.length === 1 && typeof values[0] === 'string' && values[0].length <= 4096) {
      const {response} = await fetchPublic(values[0]);
      const type = response.headers['content-type']?.split(';')[0]?.toLowerCase() ?? '';
      if (response.status !== 200 || !['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(type)) {
        throw new InputError('The preview image is unavailable or uses an unsupported format.');
      }
      return new Response(new Uint8Array(response.body), {headers: {'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox"}});
    }
    const tool = typeof slug === 'string' && Object.hasOwn(seoToolBySlug, slug) ? seoToolBySlug[slug] : undefined;
    if (!tool || !['remote','page'].includes(tool.mode)) throw new InputError('Unknown online tool.');
    if (!Array.isArray(values) || values.length !== tool.fields.length || values.some(value => typeof value !== 'string')) {
      throw new InputError('Enter the requested tool inputs.');
    }
    const inputs = (values as string[]).map((value, index) => {
      const field = tool.fields[index];
      if (value.length > (field.type === 'textarea' ? 250_000 : 4096)) throw new InputError(field.label + ' exceeds the input limit.');
      if (!field.optional && !value.trim()) throw new InputError('Enter ' + field.label.toLowerCase() + '.');
      if (field.options && !field.options.includes(value)) throw new InputError('Choose a valid ' + field.label.toLowerCase() + '.');
      return field.type === 'textarea' ? value : value.trim();
    });
    if (tool.mode === 'page' && !inputs[0]) throw new InputError('Enter a public page URL.');
    return NextResponse.json(await runRemote(tool, inputs), {headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    let message = error instanceof InputError ? error.message : 'The request could not be completed.';
    if (error instanceof Error && !(error instanceof SyntaxError) && !(error instanceof InputError)) {
      if (error.name === 'AbortError' || error.name === 'TimeoutError') message = 'The website request timed out.';
      else if ('code' in error && !['ERR_INVALID_URL'].includes(String(error.code))) message = 'The remote website could not be reached or did not provide a usable response.';
      else message = error.message.slice(0, 500);
    } else if (error instanceof SyntaxError) {
      message = 'The source or service response could not be parsed.';
    }
    return NextResponse.json({error: message}, {status: 400, headers: {'Cache-Control': 'no-store'}});
  } finally {
    active--;
  }
}
