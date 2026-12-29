import {seoTools} from './seo-catalog.ts';

export type Category='Image'|'Text'|'Developer'|'SEO'|'Keyword'|'Business';
export type Tool={slug:string;name:string;category:Category;description:string;icon:string;example:string;aliases?:string[]};
export const tools:Tool[]=[
{slug:'image-compressor',aliases:['Image Compression Tool'],name:'Image Compressor',category:'Image',description:'Reduce image size with adjustable JPEG quality, right in your browser.',icon:'Minimize2',example:'Compress a large product photo before uploading it to your store.'},
{slug:'image-resizer',name:'Image Resizer',category:'Image',description:'Resize a photo to precise pixel dimensions with optional aspect ratio lock.',icon:'Scaling',example:'Resize a website banner to 1200 × 630 pixels.'},
{slug:'webp-converter',aliases:['WebP Image Converter'],name:'WebP Converter',category:'Image',description:'Convert PNG, JPEG or WebP images into optimized WebP files.',icon:'Image',example:'Convert a PNG hero image to WebP for faster loading.'},
{slug:'png-converter',name:'PNG Converter',category:'Image',description:'Convert supported raster images to lossless PNG.',icon:'FileImage',example:'Save a WebP image in PNG format for a design project.'},
{slug:'word-counter',aliases:['Character Counter'],name:'Word Counter',category:'Text',description:'Count words, characters, lines and estimated reading time.',icon:'Type',example:'Measure the length of a draft blog post before publishing.'},
{slug:'case-converter',name:'Case Converter',category:'Text',description:'Transform text into uppercase, lowercase, title case or sentence case.',icon:'CaseSensitive',example:'Clean up inconsistent capitalization in a headline.'},
{slug:'text-cleaner',name:'Text Cleaner',category:'Text',description:'Remove duplicate lines, excess spaces and empty lines.',icon:'Eraser',example:'Clean a copied list of email addresses or keywords.'},
{slug:'slug-generator',name:'URL Slug Generator',category:'SEO',description:'Turn a page title into a clean, readable URL slug.',icon:'Link2',example:'Convert “Best Web Tools in India” to best-web-tools-in-india.'},
{slug:'meta-tag-generator',name:'Meta Tag Generator',category:'SEO',description:'Create escaped HTML title, description and Open Graph tags.',icon:'Tags',example:'Prepare the metadata for a new service landing page.'},
{slug:'utm-builder',name:'UTM Link Builder',category:'SEO',description:'Add campaign parameters to a link for analytics tracking.',icon:'TrendingUp',example:'Create a tracked link for a newsletter campaign.'},
{slug:'json-formatter',name:'JSON Formatter',category:'Developer',description:'Validate, beautify and minify JSON data instantly.',icon:'Braces',example:'Format a compact API response for debugging.'},
{slug:'base64',name:'Base64 Encoder / Decoder',category:'Developer',description:'Encode and decode UTF-8 text using Base64.',icon:'Binary',example:'Inspect a Base64-encoded payload without sending it online.'},
{slug:'url-encoder',name:'URL Encoder / Decoder',category:'Developer',description:'Encode or decode URL components safely.',icon:'Code2',example:'Encode special characters for an HTTP query parameter.'},
{slug:'password-generator',name:'Password Generator',category:'Developer',description:'Generate random passwords using browser cryptography.',icon:'KeyRound',example:'Generate a unique password for a new account.'},
{slug:'uuid-generator',name:'UUID Generator',category:'Developer',description:'Generate random version 4 UUIDs for testing and development.',icon:'Fingerprint',example:'Create sample unique identifiers for a database fixture.'},
{slug:'sha256-generator',name:'SHA-256 Generator',category:'Developer',description:'Calculate a SHA-256 digest of UTF-8 text locally.',icon:'Hash',example:'Generate a digest to compare text integrity.'},
{slug:'timestamp-converter',name:'Timestamp Converter',category:'Developer',description:'Convert Unix seconds or milliseconds to ISO dates and back.',icon:'Clock',example:'Inspect a timestamp received from a backend log.'},
{slug:'gst-calculator',name:'GST Calculator',category:'Business',description:'Calculate inclusive or exclusive GST with a rate you select.',icon:'Calculator',example:'Estimate the tax component of a ₹1,000 supply at 18%.'},
{slug:'discount-calculator',name:'Discount Calculator',category:'Business',description:'Calculate your final price and savings from a discount.',icon:'Percent',example:'Calculate a 15% promotional discount on a ₹999 product.'},
{slug:'invoice-generator',name:'Invoice Generator',category:'Business',description:'Build a simple itemized invoice and print it or save as PDF.',icon:'Receipt',example:'Prepare a basic service invoice for a freelance client.'}
];
tools.push(...seoTools);
export const categories=['All','Keyword','SEO','Image','Text','Developer','Business'] as const satisfies readonly ('All' | Category)[];
export const toolCategories: Record<Category, string> = {
  Keyword: 'Extract phrases, group related queries and analyze keyword usage in your own text.',
  SEO: 'Inspect page metadata, redirects, links, structured data and other search visibility signals.',
  Image: 'Resize, compress and convert raster images in your browser.',
  Text: 'Count words and characters, change capitalization and clean up copied lists.',
  Developer: 'Format JSON, convert timestamps and generate identifiers or digests in your browser.',
  Business: 'Estimate GST and discounts or prepare a printable invoice.',
};
export const products=[
{slug:'landing-page-kit',name:'Landing Page Starter Kit',category:'Templates',price:0,description:'A responsive single-page HTML starter with hero, services and contact sections.',file:'/downloads/landing-page.html',icon:'LayoutTemplate'},
{slug:'seo-checklist',name:'Website SEO Checklist',category:'Resources',price:0,description:'A practical checklist for technical SEO, content and launch.',file:'/downloads/seo-checklist.txt',icon:'ListChecks'},
{slug:'invoice-template',name:'Invoice Spreadsheet Template',category:'Resources',price:0,description:'An editable CSV invoice starter for small businesses.',file:'/downloads/invoice.csv',icon:'FileSpreadsheet'},
{slug:'website-audit-pack',name:'Website Audit Workbook',category:'Business',price:299,description:'A downloadable technical and marketing audit checklist workbook.',file:null,icon:'ClipboardCheck'}
] as const;
export const services=[
{slug:'web-development',name:'Website Development',description:'Fast, accessible, responsive websites and landing pages.',icon:'Globe',deliverables:['Responsive website','SEO-ready structure','Analytics integration']},
{slug:'wordpress',name:'WordPress Solutions',description:'Custom plugins, performance improvements and site maintenance.',icon:'Blocks',deliverables:['Plugin development','Performance review','Maintenance plan']},
{slug:'seo',name:'SEO & Digital Marketing',description:'Technical SEO, campaign measurement and content strategy.',icon:'LineChart',deliverables:['Technical audit','Keyword strategy','Tracking setup']},
{slug:'automation',name:'Software & Automation',description:'Custom dashboards, integrations and workflows for your team.',icon:'Workflow',deliverables:['Workflow discovery','Custom integrations','Documentation']}
] as const;
