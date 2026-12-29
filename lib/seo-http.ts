import {lookup} from 'node:dns/promises';
import {request as httpRequest, type IncomingHttpHeaders} from 'node:http';
import {request as httpsRequest} from 'node:https';
import {isIP, type LookupFunction} from 'node:net';
import {checkServerIdentity, connect} from 'node:tls';
import {brotliDecompressSync, gunzipSync, inflateSync} from 'node:zlib';
import ipaddr from 'ipaddr.js';
import {httpUrl} from './seo-shared.ts';

export const maxPageBytes = 2 * 1024 * 1024;
export const seoAgent = 'WebTechIndiaSEO/1.0';
const redirects = new Set([301, 302, 303, 307, 308]);

export function publicAddress(address: string) {
  const parsed = ipaddr.process(address);
  if (parsed.range() !== 'unicast') return false;
  if (parsed.kind() === 'ipv4') {
    const ip = parsed as ipaddr.IPv4;
    return !ip.match(ipaddr.IPv4.parse('192.0.0.0'), 24) && !ip.match(ipaddr.IPv4.parse('192.88.99.0'), 24);
  }
  const ip = parsed as ipaddr.IPv6;
  return ip.match(ipaddr.IPv6.parse('2000::'), 3) && !ip.match(ipaddr.IPv6.parse('2001::'), 23);
}

export function publicUrl(value: string) {
  const url = httpUrl(value);
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (url.port || (!isIP(host) && (!host.includes('.') || /(?:^|\.)(?:localhost|internal|local|home\.arpa)$/.test(host))) ||
      (isIP(host) && !publicAddress(host))) {
    throw Error('Use a public website on a standard HTTP or HTTPS port.');
  }
  url.hash = '';
  return url;
}

export async function publicEndpoint(url: URL, signal: AbortSignal) {
  signal.throwIfAborted();
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  const family = isIP(host);
  const records = family ? [{address: host, family}] : await new Promise<Awaited<ReturnType<typeof lookupAll>>>((resolve, reject) => {
    const abort = () => reject(Error('The lookup timed out.'));
    signal.addEventListener('abort', abort, {once: true});
    lookupAll(host).then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
  signal.throwIfAborted();
  if (!records.length || records.some(record => !publicAddress(record.address))) throw Error('This host does not resolve exclusively to public addresses.');
  const ipv4 = records.find(record => record.family === 4);
  return ipv4 ?? records[0];
}

function lookupAll(host: string) {
  return lookup(host, {all: true});
}

export type PublicResponse = {
  url: string;
  status: number;
  statusText: string;
  headers: IncomingHttpHeaders;
  body: Buffer;
  elapsedMs: number;
};

async function requestPage(url: URL, signal: AbortSignal, readBody: boolean): Promise<PublicResponse> {
  const start = performance.now();
  const endpoint = await publicEndpoint(url, signal);
  const pinnedLookup: LookupFunction = (_host, options, callback) => {
    if (options.all) callback(null, [endpoint]);
    else callback(null, endpoint.address, endpoint.family);
  };
  return new Promise((resolve, reject) => {
    const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const req = request(url, {
      method: 'GET',
      agent: false,
      lookup: pinnedLookup,
      signal,
      maxHeaderSize: 24 * 1024,
      headers: {'User-Agent': seoAgent, Accept: '*/*', 'Accept-Encoding': 'identity'}
    }, response => {
      const status = response.statusCode ?? 0;
      const info = {url: url.href, status, statusText: response.statusMessage ?? '', headers: response.headers, elapsedMs: Math.round(performance.now() - start)};
      response.on('error', reject);
      if (!readBody || (redirects.has(status) && response.headers.location)) {
        resolve({...info, body: Buffer.alloc(0)});
        response.destroy();
        return;
      }
      const chunks: Buffer[] = [];
      let length = 0;
      response.on('data', (chunk: Buffer) => {
        length += chunk.length;
        if (length > maxPageBytes) {
          response.destroy(Error('The response exceeds the 2 MiB limit.'));
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => resolve({...info, body: Buffer.concat(chunks, length)}));
    });
    req.on('error', reject);
    req.end();
  });
}

export async function fetchPublic(value: string, options: {body?: boolean; follow?: boolean; signal?: AbortSignal} = {}) {
  let url = publicUrl(value);
  const signal = options.signal ?? AbortSignal.timeout(9000);
  const chain: PublicResponse[] = [];
  const seen = new Set<string>();
  for (let hop = 0; hop <= 5; hop++) {
    if (seen.has(url.href)) throw Error('A redirect loop was detected.');
    seen.add(url.href);
    const response = await requestPage(url, signal, options.body ?? true);
    chain.push(response);
    const location = response.headers.location;
    if (options.follow === false || !location || !redirects.has(response.status)) return {response, chain};
    url = publicUrl(httpUrl(location, url.href).href);
  }
  throw Error('The URL exceeds the five-redirect limit.');
}

export function responseText(response: PublicResponse) {
  const encoding = response.headers['content-encoding']?.toLowerCase();
  const opts = {maxOutputLength: maxPageBytes};
  const body = encoding === 'gzip' ? gunzipSync(response.body, opts)
    : encoding === 'br' ? brotliDecompressSync(response.body, opts)
    : encoding === 'deflate' ? inflateSync(response.body, opts) : response.body;
  if (encoding && !['identity','gzip','br','deflate'].includes(encoding)) throw Error('The server returned an unsupported content encoding.');
  const charset = /charset\s*=\s*["']?([\w-]+)/i.exec(response.headers['content-type'] ?? '')?.[1]
    ?? /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(body.subarray(0, 1024).toString('ascii'))?.[1]
    ?? 'utf-8';
  try { return new TextDecoder(charset).decode(body); }
  catch { return new TextDecoder().decode(body); }
}

export async function certificate(value: string) {
  const url = publicUrl(value.includes('://') ? value : 'https://' + value);
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.search) throw Error('Enter an HTTPS hostname.');
  const signal = AbortSignal.timeout(8000);
  const endpoint = await publicEndpoint(url, signal);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  return new Promise<string>((resolve, reject) => {
    // Connect to the verified address while checking the certificate for the original hostname.
    const socket = connect({host: endpoint.address, port: 443, servername: isIP(host) ? undefined : host, rejectUnauthorized: false}, () => {
      const cert = socket.getPeerCertificate();
      if (!cert?.valid_to) { reject(Error('No TLS certificate was presented.')); socket.destroy(); return; }
      const identity = checkServerIdentity(host, cert);
        resolve([
          'Hostname: ' + host, 'Subject: ' + (cert.subject?.CN ?? 'unavailable'), 'Issuer: ' + (cert.issuer?.CN ?? 'unavailable'),
          'Valid from: ' + cert.valid_from, 'Valid until: ' + cert.valid_to,
          'Days until expiry: ' + Math.floor((Date.parse(cert.valid_to) - Date.now()) / 86_400_000),
          'Trust validation: ' + (socket.authorized ? 'passed' : (socket.authorizationError ?? 'failed')),
          'Hostname validation: ' + (identity ? identity.message : 'passed'),
          'TLS protocol: ' + socket.getProtocol()
        ].join('\n'));
      socket.destroy();
    });
    const abort = () => socket.destroy(Error('The certificate lookup timed out.'));
    signal.addEventListener('abort', abort, {once: true});
    socket.once('close', () => signal.removeEventListener('abort', abort));
    if (signal.aborted) abort();
    socket.on('error', reject);
  });
}
