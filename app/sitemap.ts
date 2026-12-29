import type {MetadataRoute} from 'next';
import {tools,services} from '@/lib/catalog';
export default function sitemap():MetadataRoute.Sitemap{return ['','/tools','/marketplace','/services','/pricing','/contact','/privacy','/terms',...tools.map(t=>'/tools/'+t.slug),...services.map(t=>'/services/'+t.slug)].map(p=>({url:'https://webtechindia.online'+p,changeFrequency:p.startsWith('/tools')?'monthly':'weekly',priority:p===''?1:p.startsWith('/tools')?.8:.6}))}
