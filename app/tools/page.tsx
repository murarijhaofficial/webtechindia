import ToolDirectory from '@/components/ToolDirectory';
export const metadata={title:'All 20 Free Online Tools',description:'Explore free browser-based tools for image processing, text, development, SEO and business.',alternates:{canonical:'/tools'}};
export default function Page(){return <><div className="page-head"><div className="container"><span className="kicker">TOOL DIRECTORY</span><h1>Find the right tool.</h1><p>20 free tools. No account required for processing.</p></div></div><section className="container section"><ToolDirectory/></section></>}
