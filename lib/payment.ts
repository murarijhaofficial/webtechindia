import {createHmac,timingSafeEqual} from 'node:crypto';
export function verifyWebhook(raw:string,signature:string,secret:string){if(!secret||!/^[a-f0-9]{64}$/i.test(signature))return false;const expected=createHmac('sha256',secret).update(raw).digest();return timingSafeEqual(expected,Buffer.from(signature,'hex'))}
export const sandboxAmount=29900;
