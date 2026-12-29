import {configured} from '@/lib/server';
import ContactForm from '@/components/ContactForm';
export const dynamic='force-dynamic';
export const metadata={title:'Contact',description:'Request a quote for development, marketing or custom software.',alternates:{canonical:'/contact'}};
export default function Page(){return <><div className="page-head"><div className="container"><h1>Tell us what you need.</h1><p>Share a project brief and your contact details.</p></div></div><section className="container section"><div className="panel" style={{maxWidth:760,margin:'auto'}}>{configured()?<ContactForm/>:<div className="notice">Enquiries are temporarily unavailable until the database and account service are configured.</div>}</div></section></>}
