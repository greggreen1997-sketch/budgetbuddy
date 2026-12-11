'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const manifest=require('./source-manifest.json'),root=path.resolve(__dirname,'..');
for(const f of manifest.files){const bytes=fs.readFileSync(path.join(root,f.path));const sha=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');if(bytes.length!==f.size||sha!==f.sha)throw Error('Source mismatch: '+f.path);console.log('PASS '+f.path)}
console.log(manifest.files.length+' production files verified against '+manifest.productionCommit);
