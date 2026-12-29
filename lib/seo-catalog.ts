export type SeoField = {
  id: string;
  label: string;
  placeholder?: string;
  type?: 'textarea' | 'url' | 'date' | 'number' | 'file';
  options?: string[];
  optional?: boolean;
};

type SeoMode = 'local' | 'page' | 'remote' | 'image';

export type SeoTool = {
  slug: string;
  name: string;
  description: string;
  category: 'SEO';
  icon: string;
  example: string;
  mode: SeoMode;
  fields: SeoField[];
  action: string;
  extension?: string;
  aliases?: string[];
};

const field = (label: string, placeholder?: string, type?: SeoField['type']): SeoField => ({id: '', label, placeholder, type});
const area = (label: string, placeholder?: string) => field(label, placeholder, 'textarea');
const url = (label = 'Page URL') => field(label, 'https://example.com/page', 'url');
const optional = (value: SeoField): SeoField => ({...value, optional: true});
const choice = (label: string, ...options: string[]): SeoField => ({id: '', label, options});
const html = optional(area('Or paste page HTML'));
const pageInput = [optional(url()), html];
const text = area('Text to analyze');
const topic = field('Topic or target keyword');
const domain = field('Domain', 'example.com');
const place = field('Google Place ID', 'ChIJ...');
const paste = area('Paste your text');
const cmp = [area('Original text'), area('Comparison text')];
const review = [place];
const serp = [topic, domain, choice('Market', 'IN', 'US', 'GB', 'CA', 'AU', 'DE', 'FR', 'SG', 'AE'), area('Organic result URLs in ranking order', 'https://first.example/\nhttps://second.example/')];
const performance = [url(), choice('Device', 'mobile', 'desktop')];
const pageReport = [optional(url()), html, optional(topic)];
const social = [field('Title'), area('Description'), url(), optional(url('Image URL')), optional(field('Site name'))];
const link = field('Target domain or page URL', 'https://example.com/');
const profileChecks = ['Business name matches signage', 'Primary category is accurate', 'Address or service area is accurate', 'Phone and website are current', 'Business hours are current', 'Recent photos are uploaded', 'Reviews have responses'];
export {profileChecks};

function tool(slug: string, name: string, description: string, fields: SeoField[], mode: SeoMode = 'local', action = 'Generate', extension?: string): SeoTool {
  return {slug, name, description, fields: fields.map((value, index) => ({...value, id: String(index)})), mode, action, extension, category: 'SEO', icon: 'ClipboardCheck', example: description, ...(slug === 'local-business-schema-generator' ? {aliases: ['Local Schema Generator']} : {})};
}
const page = (slug: string, name: string, description: string, fields = pageInput) => tool(slug, name, description, fields, 'page', 'Analyze');
const remote = (slug: string, name: string, description: string, fields: SeoField[], action = 'Check', extension?: string) => tool(slug, name, description, fields, 'remote', action, extension);
const local = (slug: string, name: string, description: string, fields: SeoField[], action = 'Generate', extension?: string) => tool(slug, name, description, fields, 'local', action, extension);
const schema = (slug: string, name: string, description: string, fields: SeoField[]) => local(slug + '-schema-generator', name + ' Schema Generator', description, fields, 'Generate JSON-LD', 'json');
const sources = area('Public linking pages, one URL per line', 'https://another-site.example/article');

export const seoTools = [
  page('meta-tag-analyzer', 'Meta Tag Analyzer', 'Inspect head metadata and detect duplicate or missing tags.'),
  page('title-tag-checker', 'Title Tag Checker', 'Check title presence, length and duplicate title elements.'),
  page('meta-description-checker', 'Meta Description Checker', 'Check description presence, length and duplicate tags.'),
  local('google-serp-preview', 'Google SERP Preview', 'Preview an approximate mobile or desktop search snippet.', [...social.slice(0, 3), choice('Device', 'desktop', 'mobile')], 'Preview'),
  page('heading-tag-checker', 'Heading Tag Checker', 'Inspect the H1–H6 outline and identify skipped heading levels.'),
  page('image-alt-text-checker', 'Image Alt Text Checker', 'Find images with missing, blank or populated alt attributes.'),
  page('seo-content-analyzer', 'SEO Content Analyzer', 'Measure visible text, readability and target phrase usage.', pageReport),
  page('internal-link-analyzer', 'Internal Link Analyzer', 'Review same-host destinations and anchor text. Enter the page URL to classify links in pasted HTML.'),
  page('on-page-seo-score-checker', 'On-Page SEO Score Checker', 'Score a page against a transparent set of on-page checks.'),
  local('xml-sitemap-generator', 'XML Sitemap Generator', 'Build a sitemap from up to 5,000 URLs on one host.', [area('One absolute URL per line', 'https://example.com/\nhttps://example.com/about')], 'Generate sitemap', 'xml'),
  local('robots-txt-generator', 'Robots.txt Generator', 'Generate crawler rules and an optional sitemap directive.', [optional(field('User agent', '*')), optional(area('Disallow paths, one per line')), optional(area('Allow paths, one per line')), optional(url('Sitemap URL'))], 'Generate robots.txt'),
  local('robots-txt-validator', 'Robots.txt Validator', 'Lint crawler rules and optionally test a URL against a user agent.', [area('Robots.txt content'), optional(url('URL to test')), optional(field('Crawler user agent', 'Googlebot'))], 'Validate'),
  page('canonical-tag-checker', 'Canonical Tag Checker', 'Inspect HTML and HTTP canonical declarations and resolve relative targets.'),
  remote('http-status-code-checker', 'HTTP Status Code Checker', 'Check the status code returned by the requested URL.', [url()]),
  remote('redirect-checker', 'Redirect Checker', 'Trace HTTP redirects and identify the final destination.', [url()]),
  page('broken-link-checker', 'Broken Link Checker', 'Check the first 10 unique same-host links on a public page.', [url()]),
  page('mobile-friendly-layout-checker', 'Mobile Friendly Layout Checker', 'Inspect mobile viewport and fixed-width markup. Open the page on a phone to verify rendered layout.'),
  local('hreflang-tag-generator', 'Hreflang Tag Generator', 'Generate alternate-language tags from locale and URL pairs.', [area('One locale and URL per line', 'en-IN https://example.com/in\nen https://example.com/en\nx-default https://example.com/')], 'Generate hreflang', 'html'),
  page('url-indexability-checker', 'URL Indexability Checker', 'Check status, robots directives and canonical signals. Search engine index status may differ.', [url(), optional(field('Crawler user agent', 'Googlebot'))]),
  remote('backlink-checker', 'Backlink Checker', 'Verify inbound links on up to 10 public source pages you supply.', [link, sources]),
  remote('referring-domain-checker', 'Referring Domain Checker', 'Group verified backlinks by referring domain using the public source pages you supply.', [link, sources]),
  remote('anchor-text-analyzer', 'Anchor Text Analyzer', 'Count the inbound anchor text found on the public source pages you supply.', [link, sources]),
  remote('domain-authority-checker', 'Domain Authority Checker', 'Calculate a transparent domain backlink score from the public source pages you supply.', [domain, sources]),
  remote('page-authority-checker', 'Page Authority Checker', 'Calculate a transparent page backlink score from the public source pages you supply.', [url(), sources]),
  remote('domain-age-checker', 'Domain Age Checker', 'Calculate time since the domain registration date reported by RDAP.', [domain]),
  remote('whois-rdap-lookup', 'WHOIS / RDAP Lookup', 'Retrieve public registration information via the IANA RDAP bootstrap.', [domain], 'Look up', 'json'),
  remote('domain-availability-checker', 'Domain Availability Checker', 'Check registry RDAP for registration. Confirm purchase availability with a registrar.', [domain]),
  page('outbound-link-checker', 'Outbound Link Checker', 'List external destinations and rel attributes. Enter the page URL to classify relative links.'),
  page('link-extractor', 'Link Extractor', 'Extract HTTP links and anchor text from a page or pasted HTML.'),
  remote('website-speed-test', 'Website Speed Test', 'Run a keyless PageSpeed Insights check or measure the main response from our server.', performance, 'Run speed test'),
  remote('core-web-vitals-checker', 'Core Web Vitals Checker', 'Check LCP, INP and CLS using available field data or your own p75 measurements.', [...performance, optional(field('75th-percentile LCP (ms)', '2400', 'number')), optional(field('75th-percentile INP (ms)', '180', 'number')), optional(field('75th-percentile CLS', '0.08', 'number'))]),
  remote('page-size-checker', 'Page Size Checker', 'Measure the main response body and report its content type and encoding.', [url()]),
  remote('server-response-time-checker', 'Server Response Time Checker', 'Measure time to response headers from the tool server, including DNS and connection setup.', [url()]),
  remote('html-minifier', 'HTML Minifier', 'Minify HTML while retaining meaningful whitespace.', [area('HTML source')], 'Minify HTML', 'html'),
  remote('css-minifier', 'CSS Minifier', 'Minify CSS with Lightning CSS.', [area('CSS source')], 'Minify CSS', 'css'),
  remote('javascript-minifier', 'JavaScript Minifier', 'Minify JavaScript with esbuild without executing it.', [area('JavaScript source')], 'Minify JavaScript', 'js'),
  local('lazy-loading-code-generator', 'Lazy Loading Code Generator', 'Generate native lazy-loading markup for an image or iframe.', [choice('Element', 'Image', 'Iframe'), url('Resource URL'), field('Image alt text or iframe title'), field('Width', '800', 'number'), field('Height', '450', 'number')], 'Generate HTML', 'html'),
  local('readability-checker', 'Readability Checker', 'Estimate English Flesch Reading Ease and grade level.', [text], 'Analyze readability'),
  local('plagiarism-checker', 'Plagiarism Checker', 'Find verbatim overlap against a source you supply. Compare one source at a time.', [area('Text to check'), area('Reference source text')], 'Check source overlap'),
  local('duplicate-content-checker', 'Duplicate Content Checker', 'Compare two supplied texts for exact matches and near-duplicate passages.', cmp, 'Compare content'),
  local('blog-title-generator', 'Blog Title Generator', 'Create editable title ideas for a topic and audience.', [topic, optional(field('Audience'))]),
  local('content-outline-generator', 'Content Outline Generator', 'Draft a structured Markdown article outline for your topic.', [topic, optional(field('Audience'))], 'Generate outline', 'md'),
  local('text-summarizer', 'Text Summarizer', 'Extract representative sentences from your source text.', [paste, choice('Sentence count', '3', '1', '2', '5')], 'Summarize'),
  local('faq-generator', 'FAQ Generator', 'Generate editable questions and answer prompts for a topic.', [topic]),
  local('text-comparison-tool', 'Text Comparison Tool', 'Compare two texts and see added and removed lines.', cmp, 'Compare text'),
  schema('article', 'Article', 'Generate Article structured data for a published page.', [field('Headline'), field('Author name'), url('Article URL'), url('Image URL'), field('Publication date', undefined, 'date')]),
  schema('faq', 'FAQ', 'Generate FAQPage JSON-LD from question and answer pairs.', [area('One question | answer pair per line')]),
  schema('product', 'Product', 'Generate Product JSON-LD with a price and availability.', [field('Product name'), area('Description'), url('Image URL'), url('Product URL'), field('Price', '999', 'number'), field('Currency code', 'INR'), choice('Availability', 'InStock', 'OutOfStock', 'PreOrder')]),
  schema('local-business', 'Local Business', 'Generate local schema with business contact and postal address details.', [field('Business name'), url('Website URL'), field('Phone'), field('Street address'), field('City'), field('Region'), field('Postal code'), field('Country code', 'IN')]),
  schema('organization', 'Organization', 'Generate organization details and optional profile URLs.', [field('Organization name'), url('Website URL'), url('Logo URL'), optional(area('Profile URLs, one per line'))]),
  schema('breadcrumb', 'Breadcrumb', 'Generate BreadcrumbList JSON-LD from named URLs.', [area('One label | URL pair per line', 'Home | https://example.com/\nServices | https://example.com/services')]),
  schema('review', 'Review', 'Generate a Review with a rating, author and reviewed item.', [field('Item name'), choice('Item type', 'Product', 'Book', 'Movie', 'SoftwareApplication'), field('Author name'), choice('Rating', '5', '4', '3', '2', '1'), area('Review text')]),
  schema('video', 'Video', 'Generate VideoObject JSON-LD with thumbnail and publication date.', [field('Video name'), area('Description'), url('Thumbnail URL'), field('Upload date', undefined, 'date'), url('Video content or embed URL'), choice('URL type', 'embedUrl', 'contentUrl')]),
  schema('job-posting', 'Job Posting', 'Generate JobPosting JSON-LD for an onsite opening.', [field('Job title'), area('Description'), field('Employer name'), url('Employer website'), field('Date posted', undefined, 'date'), field('Valid through', undefined, 'date'), field('Street address'), field('City'), field('Region'), field('Postal code'), field('Country code', 'IN')]),
  local('json-ld-validator', 'JSON-LD Validator', 'Check JSON syntax, JSON-LD keywords and common Schema.org structure.', [area('JSON-LD or a JSON-LD script tag')], 'Validate JSON-LD'),
  local('google-review-link-generator', 'Google Review Link Generator', 'Build a Google review link from a Place ID.', review),
  local('google-business-profile-audit', 'Google Business Profile Audit', 'Score a profile from observations you verify against a checklist.', profileChecks.map(label => choice(label, 'Unverified', 'Yes', 'No')), 'Audit profile'),
  local('local-keyword-generator', 'Local Keyword Generator', 'Combine a service with local search modifiers and target areas.', [field('Service or product'), area('Cities or neighborhoods, one per line')]),
  local('nap-consistency-checker', 'NAP Consistency Checker', 'Compare business name, address and phone across supplied listings.', [field('Official business name'), field('Official address'), field('Official phone'), area('One listing | name | address | phone per line')], 'Check listings'),
  local('google-maps-embed-generator', 'Google Maps Embed Generator', 'Build an iframe from a business name, address or Google Maps embed URL.', [field('Business address or Google Maps embed URL')], 'Generate embed', 'html'),
  local('local-business-citation-tracker', 'Local Business Citation Tracker', 'Keep a citation list in this browser and export it as CSV.', [optional(area('One directory | listing URL | status per line'))], 'Save and export', 'csv'),
  local('service-area-page-generator', 'Service Area Page Generator', 'Create an editable page draft using your service, area and original proof points.', [field('Service'), field('City or service area'), field('Business name'), area('Local experience or differentiators'), url('Contact URL')], 'Generate page', 'md'),
  page('location-page-seo-checker', 'Location Page SEO Checker', 'Check page metadata, location mentions and local business signals.', [...pageInput, field('City or neighborhood')]),
  local('google-review-qr-code-generator', 'Google Review QR Code Generator', 'Create a downloadable QR code for a Google review link.', review, 'Generate QR code'),
  local('open-graph-generator', 'Open Graph Generator', 'Create a share-card tag set with image metadata and page type.', [...social, choice('Page type', 'website', 'article'), optional(field('Image alt text'))], 'Generate Open Graph', 'html'),
  page('open-graph-preview', 'Open Graph Preview', 'Read Open Graph metadata and preview the resulting share card.'),
  local('social-card-generator', 'Social Card Generator', 'Create and download a 1200 × 630 social share image with your title and description.', [field('Card title'), area('Card description'), optional(field('Brand name')), optional(field('Background color', '#172554'))], 'Generate card'),
  local('youtube-title-generator', 'YouTube Title Generator', 'Draft YouTube titles for your video topic and audience.', [topic, optional(field('Audience'))]),
  local('youtube-description-generator', 'YouTube Description Generator', 'Draft a video description from your own summary, highlights and links.', [topic, area('Video summary and highlights'), optional(url('Call-to-action URL'))]),
  local('youtube-tag-generator', 'YouTube Tag Generator', 'Build a comma-separated list of video tags from a topic and related terms.', [topic, optional(area('Related terms, comma-separated'))]),
  local('hashtag-generator', 'Hashtag Generator', 'Convert subjects and phrases into usable hashtags.', [area('Topics, comma- or line-separated')]),
  local('social-media-character-counter', 'Social Media Character Counter', 'Count characters against common social post and video title limits.', [choice('Format', 'X post', 'Instagram caption', 'LinkedIn post', 'YouTube title', 'YouTube description'), optional(paste)], 'Count characters'),
  tool('social-image-resizer', 'Social Image Resizer', 'Crop and resize an image to a standard social-card, square or story size.', [field('Image file', undefined, 'file'), choice('Social size', 'Social card 1200×630', 'Square 1080×1080', 'Portrait 1080×1350', 'Story 1080×1920', 'YouTube thumbnail 1280×720')], 'image', 'Resize image'),
  page('website-seo-audit', 'Website SEO Audit', 'Audit a public page and check its robots.txt, sitemap and indexability signals.', [url()]),
  local('serp-rank-checker', 'SERP Rank Checker', 'Find the position of a domain in the organic search results you supply.', serp, 'Check position'),
  page('competitor-seo-analyzer', 'Competitor SEO Analyzer', 'Compare two pages on title, content, headings, links and on-page SEO score.', [url('Your page URL'), url('Competitor page URL')]),
  local('keyword-position-tracker', 'Keyword Position Tracker', 'Save ranking snapshots in this browser from the organic search results you supply.', serp, 'Check and save position'),
  remote('seo-report-generator', 'SEO Report Generator', 'Generate a downloadable Markdown report for a public page.', [url()], 'Generate report', 'md'),
  page('website-technology-detector', 'Website Technology Detector', 'Identify technology signals in public HTML and HTTP headers.'),
  remote('ssl-certificate-checker', 'SSL Certificate Checker', 'Inspect a public HTTPS certificate, hostname validation and expiration.', [domain]),
  remote('dns-lookup-tool', 'DNS Lookup Tool', 'Query DNS records for a hostname.', [domain, choice('Record type', 'A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA', 'CAA', 'HTTPS', 'SRV')], 'Look up', 'json'),
  page('geo-readiness-checker', 'GEO Readiness Checker', 'Check source attribution, entity signals and extractable structure as editorial indicators.'),
  page('answer-engine-optimization-checker', 'Answer Engine Optimization Checker', 'Check for direct answers, question headings and structured content as editorial indicators.'),
];

export const seoToolBySlug = Object.fromEntries(seoTools.map(item => [item.slug, item])) as Record<string, SeoTool | undefined>;
