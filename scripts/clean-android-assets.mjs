// Capacitor copies files without removing old bundle hashes. Clear the entire
// generated directory and fail if it remains. Avoid a trailing slash in rm's URL.
import { rm, access } from 'node:fs/promises';
const target=new URL('../android/app/src/main/assets/public',import.meta.url);
await rm(target,{recursive:true,force:true});
try{await access(target);throw new Error('Android assets were not cleared.');}catch(error){if(error.code!=='ENOENT')throw error;}
console.log('Cleared generated Android web assets.');
