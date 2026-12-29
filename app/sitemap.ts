import type {MetadataRoute} from 'next';
import {tools,services,toolCategories} from '@/lib/catalog';
export default function sitemap():MetadataRoute.Sitemap{return ['','/tools','/marketplace','/services','/pricing','/contact','/privacy','/terms',...Object.keys(toolCategories).map(c=>'/tools/category/'+c.toLowerCase()),...tools.map(t=>'/tools/'+t.slug),...services.map(t=>'/services/'+t.slug)].map(p=>({url:'https://webtechindia.online'+p,changeFrequency:p.startsWith('/tools')?'monthly':'weekly',priority:p===''?1:p.startsWith('/tools')?.8:.6}))}
