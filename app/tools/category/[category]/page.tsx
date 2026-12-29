import Link from 'next/link';
import {notFound} from 'next/navigation';
import ToolDirectory from '@/components/ToolDirectory';
import {toolCategories, type Category} from '@/lib/catalog';

const entries = Object.keys(toolCategories) as Category[];
type Props = {params: Promise<{category: string}>};

export function generateStaticParams() {
  return entries.map(name => ({category: name.toLowerCase()}));
}

async function findCategory(params: Props['params']) {
  const {category} = await params;
  const name = entries.find(item => item.toLowerCase() === category);
  if (!name) notFound();
  return {name, description: toolCategories[name], path: '/tools/category/' + category};
}

export async function generateMetadata({params}: Props) {
  const {name, description, path} = await findCategory(params);
  return {title: name + ' Tools', description, alternates: {canonical: path}, openGraph: {title: name + ' Tools', description}};
}

export default async function Page({params}: Props) {
  const {name, description} = await findCategory(params);
  return <>
    <div className="page-head"><div className="container">
      <nav className="breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden>›</span>
        <Link href="/tools">Tools</Link><span aria-hidden>›</span><span aria-current="page">{name}</span></nav>
      <h1>{name} tools</h1><p>{description}</p>
    </div></div>
    <section className="container section"><ToolDirectory category={name}/></section>
  </>;
}
