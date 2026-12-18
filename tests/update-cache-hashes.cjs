'use strict';
// Run after updating all release metadata and shell files, before cache tests.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.join(__dirname,'..'),sw=path.join(root,'sw.js'),source=fs.readFileSync(sw,'utf8');
const files=source.match(/^const FILES=\[([^\n]+)\];$/m)?.[1].split(',').map(s=>s.replace(/^'|'$/g,''));
if(!files?.length||files.some(p=>!/^\.\/[a-zA-Z0-9._-]*(?:\?v=\d+(?:\.\d+)+)?$/.test(p)))throw Error('Unexpected shell list');
const hashes=Object.fromEntries(files.map(p=>[p,createHash('sha256').update(fs.readFileSync(path.join(root,p==='./'?'index.html':p.slice(2).split('?')[0]))).digest('hex')]));
const next=source.replace(/^const FILE_HASHES=.+;$/m,'const FILE_HASHES='+JSON.stringify(hashes)+';');
if(!next.includes('const FILE_HASHES='+JSON.stringify(hashes)+';'))throw Error('Hash manifest missing');
fs.writeFileSync(sw,next);
console.log('Updated '+files.length+' release file hashes');
