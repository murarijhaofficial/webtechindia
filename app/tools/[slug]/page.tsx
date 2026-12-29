import {tools} from '@/lib/catalog';
import {seoToolBySlug} from '@/lib/seo-catalog';
import ToolWork from '@/components/ToolWork';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {ShieldCheck, ChevronRight} from 'lucide-react';

export function generateStaticParams() {
  return tools.map(tool => ({slug: tool.slug}));
}

export async function generateMetadata({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params;
  const tool = tools.find(item => item.slug === slug);
  return tool ? {title: tool.name + ' – Free Online Tool', description: tool.description, alternates: {canonical: '/tools/' + tool.slug},
    openGraph: {title: tool.name, description: tool.description}} : {};
}

export default async function Page({params}: {params: Promise<{slug: string}>}) {
  const {slug} = await params;
  const tool = tools.find(item => item.slug === slug);
  if (!tool) notFound();
  const seo = seoToolBySlug[slug];
  const pasted = seo?.mode === 'page' && seo.fields[1]?.type === 'textarea';
  const online = seo?.mode === 'remote' || seo?.mode === 'page';
  const category = tools.filter(item => item.category === tool.category);
  const index = category.findIndex(item => item.slug === slug);
  const related = seo ? [...category.slice(index + 1, index + 5), ...category.slice(Math.max(0,index - 4), index)].slice(0,4)
    : category.filter(item => item.slug !== slug).slice(0,4);
  const origin = 'https://webtechindia.online';
  const categoryPath = '/tools/category/' + tool.category.toLowerCase();
  const toolPath = '/tools/' + tool.slug;
  const data = {
    '@context': 'https://schema.org',
    '@graph': [{
      '@type': 'WebApplication', name: tool.name, description: tool.description, url: origin + toolPath,
      isAccessibleForFree: true, applicationCategory: 'UtilitiesApplication',
    }, {
      '@type': 'BreadcrumbList',
      itemListElement: [['Home', '/'], ['Tools', '/tools'], [tool.category, categoryPath], [tool.name, toolPath]]
        .map(([name, path], index) => ({'@type': 'ListItem', name, position: index + 1, item: origin + path})),
    }],
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(data).replace(/</g, '\\u003c')}}/>
    <div className="page-head"><div className="container">
      <nav className="breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><ChevronRight size={13} aria-hidden/>
        <Link href="/tools">Tools</Link><ChevronRight size={13} aria-hidden/>
        <Link href={categoryPath}>{tool.category}</Link><ChevronRight size={13} aria-hidden/>
        <span aria-current="page">{tool.name}</span></nav>
      <h1>{tool.name}</h1><p>{tool.description}</p>
    </div></div>
    <section className="container section">
      <div className="content-grid">
        <div className="panel"><h2>Use {tool.name}</h2><ToolWork key={slug} slug={slug}/></div>
        <aside className="panel related">
          <ShieldCheck color="#245bd9"/>
          <h3>{online ? 'How input is used' : 'Private by design'}</h3>
          <p>{pasted ? 'Pasted HTML is analyzed in your browser. Live URL checks and optional preview images are fetched by our server.'
            : online ? 'This tool sends the submitted input to our server to perform the check. Public data services receive the requested lookup when the tool uses them.'
            : 'Your input is processed in your browser.'}</p>
          <h3>Related tools</h3>
          {related.map(item => <Link key={item.slug} href={'/tools/' + item.slug}>{item.name} →</Link>)}
          <Link href="/tools">Browse all tools →</Link>
        </aside>
      </div>
      {seo?.guide && <div className="prose mt-8">
        <h2>How to use {tool.name}</h2><p>{seo.guide.instructions}</p>
        <h2>Example</h2><p>{seo.guide.example}</p>
        <h2>{seo.guide.question}</h2><p>{seo.guide.answer}</p>
      </div>}
      {!seo && <div className="prose mt-8">
        <h2>What can I use this for?</h2><p>{tool.example}</p>
        <h2>How to use {tool.name}</h2><p>Enter the required input or select your image, choose any options, and process it. Review the result and use the available copy, download or print option.</p>
        <h2>Do I need to create an account?</h2><p>This tool works without registration or a paid subscription.</p>
      </div>}
    </section>
  </>;
}
