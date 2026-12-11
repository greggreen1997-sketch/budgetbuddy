'use strict';
const fs=require('node:fs'),path=require('node:path'),run=require('../tests/regression.cjs');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
run({legacy:read('handover/fixtures/legacy-1.9.1/app.js'),candidate:read('app.js'),css:read('style.css'),html:read('index.html'),worker:read('sw.js'),history:read('release-notes.json')}).then(c=>{for(const n of c)console.log('PASS '+n);console.log(c.length+' checks passed')}).catch(e=>{console.error(e);process.exitCode=1});
