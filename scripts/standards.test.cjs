const {test}=require('node:test');
const assert=require('node:assert/strict');
const scales=require('../standards-data.js');
test('each standards table has four cutoffs in performance order',()=>{
 for(const data of Object.values(scales)){
  assert.deepEqual(data.ages.map(rows=>rows.length),[5,5]);
  assert.equal(data.bands.length,7);
  assert.equal(data.lifts.length,8);
  assert(data.bands.every((v,i)=>!i||v>data.bands[i-1]));
  for(const group of data.ages.concat(data.lifts)){
   if(!data.ages.includes(group))assert.equal(group.length,4);
   group.forEach((row,i)=>{
    assert.equal(row.length,4);
    const timed=group.length===5&&i>=3;
    assert(row.every((n,j)=>Number.isFinite(n)&&n>0&&(!j||(timed?n<row[j-1]:n>row[j-1]))));
   });
  }
 }
});
test('age and bodyweight boundaries reflect scoring formulas',()=>{
 assert.deepEqual(scales.Male.ages[0][4],[5.65,5.35,5.05,4.75]);
 assert.deepEqual(scales.Female.ages[1][0],[8,10,12,14]);
 assert.deepEqual(scales.Male.bands,[124,133,149,166,182,199,220]);
 assert.deepEqual(scales.Female.bands,[106,115,124,133,149,166,182]);
 assert.deepEqual(scales.Female.lifts[0][0],[49,63,73,94]);
});
