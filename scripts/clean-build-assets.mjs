// Ensure bundles from previous builds cannot be copied into the APK.
import { rm, access } from 'node:fs/promises';
const target=new URL('../dist/',import.meta.url);
await rm(target,{recursive:true,force:true});
try{await access(target);throw new Error('Build output was not cleared.');}catch(error){if(error.code!=='ENOENT')throw error;}
