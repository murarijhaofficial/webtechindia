import ToolDirectory from '@/components/ToolDirectory';
import {tools} from '@/lib/catalog';

export const metadata = {
  title: 'All ' + tools.length + ' Free Online Tools',
  description: 'Explore free tools for image processing, text, development, SEO and business.',
  alternates: {canonical: '/tools'}
};

export default function Page() {
  return <>
    <div className="page-head"><div className="container"><span className="kicker">TOOL DIRECTORY</span><h1>Find the right tool.</h1>
      <p>{tools.length} free tools. No account required.</p></div></div>
    <section className="container section"><ToolDirectory/></section>
  </>;
}