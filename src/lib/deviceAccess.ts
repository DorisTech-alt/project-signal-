import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
export function installationSecret(userId:string):string{
 const key=`signal:device:${userId}`;
 try{const stored=localStorage.getItem(key);if(stored&&/^[a-f0-9]{64}$/.test(stored))return stored;}catch{/* Storage may be disabled; challenge again next login. */}
 const secret=[...crypto.getRandomValues(new Uint8Array(32))].map(n=>n.toString(16).padStart(2,'0')).join('');
 try{localStorage.setItem(key,secret);}catch{/* Kept in memory for this challenge. */}
 return secret;
}
export async function deviceAccess(session:Session,body:Record<string,unknown>):Promise<boolean>{
 if(!supabase)throw new Error('Account services are unavailable.');
 const {data,error}=await supabase.functions.invoke('device-access',{body,timeout:15000,headers:{Authorization:`Bearer ${session.access_token}`}});
 if(error||typeof data?.verified!=='boolean')throw new Error('Device verification is unavailable. Please try again.');
 return data.verified;
}
