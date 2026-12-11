import {createRemoteJWKSet, jwtVerify} from 'jose';
import {InputError} from './validation.js';

const keysets=new Map();
export async function sessionUser(request, env) {
  const token=request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if(!token) throw new InputError('请先登录。',401);
  const issuer=env.CLERK_ISSUER;
  if(!keysets.has(issuer)) keysets.set(issuer,createRemoteJWKSet(new URL('/.well-known/jwks.json',issuer)));
  try {
    const {payload}=await jwtVerify(token,keysets.get(issuer),{issuer,algorithms:['RS256'],requiredClaims:['sub','sid','exp','iat','azp']});
    if(payload.azp!==env.SITE_ORIGIN || !String(payload.sub).startsWith('user_') || !payload.sid)throw Error();
    return payload.sub;
  }catch{throw new InputError('登录会话无效，请重新登录。',401);}
}
