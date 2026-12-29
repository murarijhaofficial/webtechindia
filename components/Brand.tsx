import Link from 'next/link';
import {Command} from 'lucide-react';
export default function Brand(){return <Link href="/" className="brand"><span className="brand-mark"><Command size={24}/></span><span>webtech<span className="brand-accent">india</span><small> .online</small></span></Link>}
