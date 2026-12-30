const {test}=require('node:test');
const assert=require('node:assert/strict');
const scales=require('../standards-data.js');
test('each standards table has four cutoffs in performance order',()=>{
 for(const data of Object.values(scales)){
  assert.deepEqual(Object.keys(data).sort(),['bands','lifts','tests']);
  assert.equal(data.tests.length,5);
  assert.equal(data.bands.length,7);
  assert.equal(data.lifts.length,8);
  assert(data.bands.every((v,i)=>!i||v>data.bands[i-1]));
  for(const group of [data.tests,...data.lifts]){
   if(group!==data.tests)assert.equal(group.length,4);
   group.forEach((row,i)=>{
    assert.equal(row.length,4);
    const timed=group.length===5&&i>=3;
    assert(row.every((n,j)=>Number.isFinite(n)&&n>0&&(!j||(timed?n<row[j-1]:n>row[j-1]))));
   });
  }
 }
});
test('one set of tests per group matches the chart, with separate classes for lifts',()=>{
 assert.deepEqual(scales.Male.tests[4],[5.7,5.4,5.1,4.8]);
 assert.deepEqual(scales.Female.tests[0],[8,10,12,14]);
 assert.deepEqual(scales.Male.bands,[124,133,149,166,182,199,220]);
 assert.deepEqual(scales.Female.bands,[106,115,124,133,149,166,182]);
 assert.deepEqual(scales.Female.lifts[0][0],[49,63,73,94]);
});
