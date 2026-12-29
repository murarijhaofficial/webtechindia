import 'server-only';
import {neon} from '@neondatabase/serverless';
import {createHash,createHmac,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {cookies} from 'next/headers';
import {NextRequest,NextResponse} from 'next/server';
const derive=promisify(scrypt);
export function db(){if(!process.env.DATABASE_URL)throw Error('Database is not configured.');return neon(process.env.DATABASE_URL)}
export const configured=()=>Boolean(process.env.DATABASE_URL&&process.env.RATE_SECRET&&process.env.APP_ORIGIN);
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export async function hashPassword(p:string){const salt=randomBytes(16).toString('hex');return salt+':'+(await derive(p,salt,64) as Buffer).toString('hex')}
export async function verifyPassword(p:string,stored:string){const [salt,key]=stored.split(':');if(!/^[a-f0-9]{32}$/.test(salt)||!/^[a-f0-9]{128}$/.test(key))return false;return timingSafeEqual(Buffer.from(key,'hex'),await derive(p,salt,64) as Buffer)}
export function sameOrigin(req:NextRequest){return Boolean(process.env.APP_ORIGIN&&req.headers.get('origin')===process.env.APP_ORIGIN)}
export const respond=(message:string,status=200)=>NextResponse.json({message},{status});
export async function limited(req:NextRequest,kind:string,identity:string,max:number,seconds:number){const secret=process.env.RATE_SECRET;if(!secret)throw Error('Rate secret missing');const ip=req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-real-ip')||'unknown';const window=Math.floor(Date.now()/1000/seconds)*seconds;const sql=db();const keys=[kind+':ip:'+ip,kind+':identity:'+identity].map(v=>createHmac('sha256',secret).update(v).digest('hex'));const result=await sql.transaction(keys.map(k=>sql`INSERT INTO rate_limits(bucket,window_start,hits) VALUES(${k},${window},1) ON CONFLICT(bucket,window_start) DO UPDATE SET hits=rate_limits.hits+1 RETURNING hits`));return result.some(r=>Number(r[0].hits)>max)}
export async function jsonBody(req:NextRequest){if(!(req.headers.get('content-type')||'').startsWith('application/json'))throw Error('Expected JSON');const chunks:Uint8Array[]=[];let len=0;const reader=req.body?.getReader();if(!reader)throw Error('Empty body');while(true){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>16384){await reader.cancel();throw Error('Request too large')}chunks.push(value)}return JSON.parse(Buffer.concat(chunks).toString('utf8'))}
const sessionName='wti_session';
export async function makeSession(userId:string,res:NextResponse){const token=randomBytes(32).toString('hex');const sql=db();await sql`INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(${digest(token)},${userId},now()+interval '7 days')`;res.cookies.set(sessionName,token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:604800});return res}
export async function currentUser(){if(!configured())return null;const token=(await cookies()).get(sessionName)?.value;if(!token||!/^[a-f0-9]{64}$/.test(token))return null;const sql=db();const rows=await sql`SELECT users.id,users.email,users.role FROM sessions JOIN users ON users.id=sessions.user_id WHERE token_hash=${digest(token)} AND expires_at>now()`;return rows[0] as {id:string,email:string,role:string}|undefined||null}
export async function logout(res:NextResponse){const token=(await cookies()).get(sessionName)?.value;if(token&&configured()){const sql=db();await sql`DELETE FROM sessions WHERE token_hash=${digest(token)}`}res.cookies.set(sessionName,'',{path:'/',httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:0});return res}
