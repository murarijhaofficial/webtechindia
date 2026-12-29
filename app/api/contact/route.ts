import {NextRequest} from 'next/server';
import {z} from 'zod';
import {configured,db,sameOrigin,respond,jsonBody,limited,currentUser} from '@/lib/server';
export const runtime='nodejs';
const schema=z.object({name:z.string().trim().min(2).max(100),email:z.string().trim().email().max(254),service:z.string().trim().min(2).max(100),message:z.string().trim().min(10).max(3000),website:z.string().max(0).optional()});
export async function POST(req:NextRequest){if(!sameOrigin(req))return respond('Invalid origin.',403);if(!configured())return respond('Enquiries are not configured yet.',503);try{const parsed=schema.safeParse(await jsonBody(req).catch(()=>null));if(!parsed.success)return respond('Complete all required fields.',400);const v=parsed.data;if(await limited(req,'contact',v.email.toLowerCase(),5,3600))return respond('Too many enquiries. Try again later.',429);const user=await currentUser();const sql=db();await sql`INSERT INTO enquiries(user_id,name,email,service,message) VALUES(${user?.id||null},${v.name},${v.email},${v.service},${v.message})`;return respond('Your enquiry has been received.',201)}catch{return respond('Unable to submit enquiry. Try again later.',503)}}
