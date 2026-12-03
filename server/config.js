import 'dotenv/config';
import { randomBytes } from 'node:crypto';
export function loadConfig(env=process.env) {
  return {
    demo: env.DEMO_MODE !== 'false',
    port: Number(env.PORT || 4000),
    origin: (env.APP_ORIGIN || env.RENDER_EXTERNAL_URL || 'http://localhost:5173').replace(/\/+$/,''),
    production: env.NODE_ENV === 'production',
    accessMode:env.DEMO_MODE!=='false'?'demo':(env.ACCESS_MODE||'password'),
    dashboardKey:env.DASHBOARD_ACCESS_KEY||'',
    ownerName:(env.ADMIN_NAME||'Branch Manager').trim()||'Branch Manager',
    jwtSecret: env.JWT_SECRET || randomBytes(48).toString('hex'),
    jwtSecretConfigured: Boolean(env.JWT_SECRET),
    mongoUri: env.MONGODB_URI,
    cloud: {cloud_name:env.CLOUDINARY_CLOUD_NAME,api_key:env.CLOUDINARY_API_KEY,api_secret:env.CLOUDINARY_API_SECRET},
  };
}
export const config=loadConfig();
export function listenHost(c,env=process.env) {
  return c.demo?'127.0.0.1':(env.HOST||(env.RENDER==='true'?'0.0.0.0':'127.0.0.1'));
}
export function validateConfig(c) {
  if (c.production && c.demo) throw new Error('Production requires DEMO_MODE=false.');
  if (!Number.isInteger(c.port)||c.port<1||c.port>65535)throw new Error('PORT must be a valid port number.');
  if(!c.demo&&!['password','private-link'].includes(c.accessMode))throw new Error('ACCESS_MODE must be private-link or password.');
  if(!c.demo&&c.accessMode==='private-link'&&(!/^[!-~]{32,256}$/.test(c.dashboardKey)||/[\"']/.test(c.dashboardKey)))throw new Error('Private dashboard access requires DASHBOARD_ACCESS_KEY: 32–256 random ASCII characters without spaces or quotes. Set it privately in Render Environment.');
  if (!c.demo && (!c.mongoUri || !Object.values(c.cloud).every(Boolean) || !c.jwtSecretConfigured || c.jwtSecret.length < 32 || c.jwtSecret.startsWith('replace-'))) {
    throw new Error('Real mode requires MONGODB_URI, all CLOUDINARY_* values, and a strong JWT_SECRET (32+ characters). See .env.example.');
  }
  let origin;try{origin=new URL(c.origin);}catch{throw new Error('APP_ORIGIN must be a valid URL.');}
  if(!['http:','https:'].includes(origin.protocol)||origin.origin!==c.origin)throw new Error('APP_ORIGIN must be an HTTP(S) origin without a path.');
  if(c.production&&origin.protocol!=='https:')throw new Error('Production requires an HTTPS APP_ORIGIN or RENDER_EXTERNAL_URL.');
}
