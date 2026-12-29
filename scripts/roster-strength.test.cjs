const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {test}=require('node:test');
const {combine}=require('../athlete-roster.js');

test('roster-only profiles show current sports without invented scores',()=>{
  const a={id:'ac8c23fe-17b0-46aa-b365-5d1d3e542eb9',name:'Test Player',year:'Fr',gender:'Female',sports:['Golf']};
  const [profile]=combine([],[a]);
  assert(profile.rosterOnly);
  assert.deepEqual(profile.sports,['Golf']);
  for(const key of ['overall','strength','academics','sportBonus','gpaRange'])assert.equal(profile[key],undefined);
  assert.equal(combine([profile],[a]).length,1);
});
test('missing strength clears overall and lift stars while preserving recorded performances',()=>{
  const row={id:'male-1',name:'Example Player',strength:null,overall:3,lifts:{bench:{value:140,score:4}},tests:{med:{value:20,score:3}}};
  const [clean]=combine([row],[]);
  assert.equal(clean.overall,null);
  assert.equal(clean.lifts.bench.score,null);
  assert.equal(clean.lifts.bench.value,140);
  assert.equal(row.lifts.bench.score,4);
  assert.equal(clean.tests.med.score,3);
});
test('public service requires a positive numeric weight and never sends the measurement',()=>{
  const sheets={};
  const ctx=vm.createContext({CacheService:{getScriptCache:()=>({get(){},put(){}})},ss:{getSheetByName:n=>sheets[n]&&{getDataRange:()=>({getValues:()=>sheets[n]})}}});
  vm.runInContext(fs.readFileSync('apps-script/Code.gs','utf8'),ctx);
  const index=vm.runInContext('getSpreadsheet_=()=>ss;METRICS.bench.raws[0]',ctx);
  const weights=[null,undefined,'',' ',0,-2,NaN,Infinity,'bad',true,137.21];
  const rows=weights.map((weight,i)=>{
    const row=['Test Person '+i,'So'];row[4]=weight;row[8]=3;row[163]=4;row[index]=140;row[index+1]=5;
    return row;
  });
  sheets['Athlete Metrics (Male)']=[...Array(5).fill([]),...rows];
  sheets['Athlete Metrics (Female)']=[];
  const payload=ctx.buildPublicPayload_();
  assert.equal(payload.athletes.length,weights.length);
  assert.equal(payload.schemaVersion,7);
  assert(!JSON.stringify(payload).includes('137.21'));
  payload.athletes.forEach((a,i)=>{
    const rated=i===weights.length-1;
    assert.equal(a.strength,rated?4:null);
    assert.equal(a.overall,rated?3:null);
    assert.equal(a.lifts.bench.value,140);
    assert.equal(a.lifts.bench.score,rated?5:null);
  });
});
