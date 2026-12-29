import {services} from '@/lib/catalog';
import {Icon} from '@/components/Icons';
import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
export const metadata={title:'Web Development & Digital Services',description:'Explore website development, WordPress, SEO and custom automation services.',alternates:{canonical:'/services'}};
export default function Page(){return <><div className="page-head"><div className="container"><span className="kicker">OUR SERVICES</span><h1>Build better, together.</h1><p>Practical solutions to grow your online presence and simplify your business.</p></div></div><section className="container section"><div className="service-grid">{services.map(s=><Link href={'/services/'+s.slug} className="service-card" key={s.slug}><Icon name={s.icon} size={28}/><h3>{s.name}</h3><p>{s.description}</p><span>Explore service <ArrowRight size={15}/></span></Link>)}</div><div className="cta-band"><div><h2>Let's discuss your requirements.</h2><p>Share your goals and receive a tailored proposal.</p></div><Link href="/contact" className="button white">Request a quote</Link></div></section></>}
