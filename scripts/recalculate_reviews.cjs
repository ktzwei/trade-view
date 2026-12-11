#!/usr/bin/env node
'use strict';
// Same engine as the static page. No network access or account credentials.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'..'),E=require('../assets/review-template-engine.js');
const input=path.resolve(process.argv[2]||path.join(root,'data/review-imports-v2.json'));
const feed=JSON.parse(fs.readFileSync(input,'utf8'));
if(feed.schema!=='trade-review-import-library'||feed.version!==2||!Array.isArray(feed.records))throw Error('Invalid review library');
const seen=new Set(),failures=[],records=[],counts={actualKnown:0,simulationResolved:0,netKnown:0};
for(const record of feed.records){
  if(!record.tradeId||seen.has(record.tradeId))throw Error('Duplicate or absent Trade ID');seen.add(record.tradeId);
  try{
    const file=path.resolve(root,record.extensions.marketFile||'');
    if(!file.startsWith(path.join(root,'data/review-market')+path.sep))throw Error('Invalid market path');
    const bytes=fs.readFileSync(file),market=JSON.parse((file.endsWith('.gz')?zlib.gunzipSync(bytes):bytes).toString('utf8'));
    const result=E.recalculate(record,market,{force:true});records.push(result);
    if(result.research.actual.mfe.state!=='unknown')counts.actualKnown++;
    if(['sl','tp'].includes(result.research.simulation.outcome))counts.simulationResolved++;
    if(result.research.account.netR!==null)counts.netKnown++;
  }catch(error){
    // Never retain a successful-looking research snapshot against new facts.
    records.push({...record,research:{tradeId:record.tradeId,status:'pending_recalculation',error:error.message}});
    failures.push({tradeId:record.tradeId,error:error.message});
  }
}
feed.records=records;feed.calculation={engineVersion:E.VERSION,calculatedAtUtc:new Date().toISOString(),...counts,failures};
feed.coverageNote=feed.coverageNote.replace('Recalculation pending.','Computed with published market packs; missing evidence remains unknown.');
const tmp=input+'.tmp';fs.writeFileSync(tmp,JSON.stringify(feed,null,2)+'\n');fs.renameSync(tmp,input);
fs.writeFileSync(path.join(root,'data/review-sync/calculation-report.json'),JSON.stringify({records:records.length,...feed.calculation},null,2)+'\n');
console.log(JSON.stringify({records:records.length,...counts,failures:failures.length}));
if(failures.length)process.exitCode=1;
