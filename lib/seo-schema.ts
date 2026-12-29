import {httpUrl, lines, pairs, result} from './seo-shared.ts';

const postalAddress = (streetAddress: string, addressLocality: string, addressRegion: string, postalCode: string, addressCountry: string) => {
  if (!/^[a-z]{2}$/i.test(addressCountry)) throw Error('Enter a two-letter country code.');
  return {'@type': 'PostalAddress', streetAddress, addressLocality, addressRegion, postalCode, addressCountry: addressCountry.toUpperCase()};
};

function date(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw Error('Enter a valid calendar date.');
  }
  return value;
}

export function schemaResult(slug: string, values: string[]) {
  const [a,b,c,d,e,f,g,h,i,j,k] = values;
  const url = (value: string) => httpUrl(value).href;
  let entity: Record<string, unknown>;
  switch (slug) {
    case 'article-schema-generator':
      entity = {'@type': 'Article', headline: a, author: {'@type': 'Person', name: b}, mainEntityOfPage: {'@id': url(c)}, image: [url(d)], datePublished: date(e)};
      break;
    case 'faq-schema-generator':
      entity = {'@type': 'FAQPage', mainEntity: pairs(a).map(([name, text]) => ({'@type': 'Question', name, acceptedAnswer: {'@type': 'Answer', text}}))};
      break;
    case 'product-schema-generator':
      if (!/^[A-Z]{3}$/i.test(f) || !Number.isFinite(Number(e)) || Number(e) < 0) throw Error('Enter a valid price and three-letter currency code.');
      entity = {'@type': 'Product', name: a, description: b, image: [url(c)], offers: {'@type': 'Offer', url: url(d), price: Number(e), priceCurrency: f.toUpperCase(), availability: 'https://schema.org/' + g}};
      break;
    case 'local-business-schema-generator':
      entity = {'@type': 'LocalBusiness', name: a, url: url(b), telephone: c, address: postalAddress(d,e,f,g,h)};
      break;
    case 'organization-schema-generator':
      entity = {'@type': 'Organization', name: a, url: url(b), logo: url(c), ...(d ? {sameAs: lines(d).map(url)} : {})};
      break;
    case 'breadcrumb-schema-generator': {
      const items = pairs(a);
      if (items.length < 2) throw Error('Add at least two breadcrumb items.');
      entity = {'@type': 'BreadcrumbList', itemListElement: items.map(([name, item], index) => ({'@type': 'ListItem', position: index + 1, name, item: url(item)}))};
      break;
    }
    case 'review-schema-generator':
      entity = {'@type': 'Review', itemReviewed: {'@type': b, name: a}, author: {'@type': 'Person', name: c}, reviewRating: {'@type': 'Rating', ratingValue: Number(d), bestRating: 5, worstRating: 1}, reviewBody: e};
      break;
    case 'video-schema-generator':
      entity = {'@type': 'VideoObject', name: a, description: b, thumbnailUrl: [url(c)], uploadDate: date(d), [f]: url(e)};
      break;
    case 'job-posting-schema-generator':
      if (date(f) < date(e)) throw Error('The expiration date must be on or after the posting date.');
      entity = {'@type': 'JobPosting', title: a, description: b, hiringOrganization: {'@type': 'Organization', name: c, sameAs: url(d)}, datePosted: e, validThrough: f, jobLocation: {'@type': 'Place', address: postalAddress(g,h,i,j,k)}};
      break;
    default: throw Error('This schema type is unavailable.');
  }
  return result(JSON.stringify({'@context': 'https://schema.org', ...entity}, null, 2).replace(/</g, '\\u003c'));
}

export function validateJsonLd(source: string) {
  const input: unknown = JSON.parse(source.trim().replace(/^<script\b[^>]*>\s*/i, '').replace(/\s*<\/script>$/i, ''));
  const issues: string[] = [];
  const types = new Set<string>();
  const inspect = (value: unknown, path: string, hasContext = false, root = false) => {
    if (Array.isArray(value)) {
      if (!value.length && root) issues.push(path + ' is empty.');
      value.forEach((item, index) => inspect(item, path + '[' + index + ']', hasContext, root));
      return;
    }
    if (!value || typeof value !== 'object') {
      if (root) issues.push(path + ' should be an object.');
      return;
    }
    const node = value as Record<string, unknown>;
    const context = node['@context'];
    if (root && !hasContext && !context) issues.push(path + ' has no @context; Schema.org markup normally includes one.');
    if (context !== undefined && context !== null && typeof context !== 'string' && typeof context !== 'object') issues.push(path + '.@context has an invalid type.');
    const type = node['@type'];
    if (type !== undefined) {
      const list = Array.isArray(type) ? type : [type];
      if (!list.length || list.some(item => typeof item !== 'string' || !item.trim())) issues.push(path + '.@type must contain strings.');
      list.forEach(item => { if (typeof item === 'string') types.add(item); });
    }
    if (node['@id'] !== undefined && typeof node['@id'] !== 'string') issues.push(path + '.@id must be a string.');
    for (const [name, child] of Object.entries(node)) {
      if (name === '@context') continue;
      if (name === '@graph' && (!child || typeof child !== 'object')) issues.push(path + '.@graph must contain nodes.');
      inspect(child, path + '.' + name, hasContext || Boolean(context));
    }
  };
  inspect(input, '$', false, true);
  if (!types.size) issues.push('No Schema.org @type declarations found.');
  return result(['Valid JSON.', 'Types: ' + ([...types].join(', ') || 'none'), ...issues, issues.length ? '' : 'No structural issues found in the checks run.', 'Rich-result eligibility requires a separate search engine test.'].filter(Boolean).join('\n'));
}
