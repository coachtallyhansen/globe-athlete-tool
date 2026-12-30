const assert=require('node:assert/strict');
const {cropGeometry}=require('./crop-portraits.cjs');
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<=t,`${a} vs ${b}`);
let r=cropGeometry(3234,4042,[.46,.105,.12,.157]);
assert.equal(r.width/r.height,10/7);
near(.157*4042/r.height,.46,.01);
near((.105*4042-r.top)/r.height,.10,.01);
assert.equal(r.warnings.length,0);
// A tightly framed original is not enlarged; a wide subject off to one side is clamped.
r=cropGeometry(1600,1120,[.30,.08,.40,.50]); assert.equal(r.width,1600);
r=cropGeometry(5000,3000,[.82,.18,.14,.30]); assert.ok(r.left+r.width<=5000);
assert.throws(()=>cropGeometry(640,480,[.3,.1,.3,.3]),/too small/);
assert.throws(()=>cropGeometry(3000,4000,null),/bounds/);
assert.throws(()=>cropGeometry(3000,4000,[.7,.1,.5,.3]),/Invalid/);
assert.throws(()=>cropGeometry(1000,2500,[.25,.05,.50,.8]),/does not fit/);
console.log('Portrait crop geometry tests passed');
