import type {Metadata} from 'next';
import {Header,Footer} from '@/components/Shell';
import './globals.css';
export const metadata:Metadata={metadataBase:new URL('https://webtechindia.online'),title:{default:'WebTech India – Free Online Tools for a Smarter Web',template:'%s | WebTech India'},description:'Free browser-based image, text, developer, SEO and business tools. No upload needed for tool processing.',openGraph:{siteName:'WebTech India',type:'website'},robots:{index:true,follow:true}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><a className="skip" href="#main">Skip to content</a><Header/><main id="main">{children}</main><Footer/></body></html>}
