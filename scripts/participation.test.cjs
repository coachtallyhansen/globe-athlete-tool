const {test}=require('node:test');
const assert=require('node:assert/strict');
const {combine,sportNames,sportIcons}=require('../athlete-roster.js');
const {choices}=require('../profile-photos.js');
const identity={id:'15241b00-1341-433e-97c6-6db5b87d7ef7',rowId:'female-20',name:'Sample Student',year:'Sr',gender:'Female',sports:['Swim']};
const chart={id:identity.rowId,name:identity.name,year:identity.year,gender:identity.gender,sports:['🏐','⚽','🎾'],strength:3,sportBonus:.3};
test('current roster replaces stale chart sports; photo choices are current only',()=>{
 const current={...identity,active:true,sports:['Volleyball','Tennis'],baselineSports:['Volleyball','Soccer','Tennis']};
 const [a]=combine([chart],[current]);
 assert.deepEqual(a.sports,['Volleyball','Tennis']);
 assert.equal(a.sportBonus,.3);
 assert.deepEqual(a.scoredSports,['Volleyball','Soccer','Tennis']);
 const photos=choices(a,[a],[{...identity,sport:'Soccer',file:'0'.repeat(32)+'.webp'},{...identity,sport:'Tennis',sourceYear:2025,file:'1'.repeat(32)+'.webp'}],[{sport:'Volleyball'},{sport:'Soccer'}]);
 assert.deepEqual(photos.map(p=>p.sport),['Tennis','Volleyball']);
 assert.equal(photos[0].sourceYear,2025);
 assert.deepEqual(chart.sports,['🏐','⚽','🎾']);
 assert.deepEqual(combine([{...chart,sports:['🏐','🏀','🎾']}],[current])[0].sports,['Volleyball','Tennis','Basketball']);
 assert.deepEqual(combine([{...chart,id:'female-22'}],[current],true)[0].sports,a.sports);
 assert.equal(combine([],[{...current,active:false}]).length,0);
});
test('seasonal repeats keep their bonus but display one badge',()=>{
 const [a]=combine([{...chart,sports:['📣','📣'],sportBonus:.2}],[]);
 assert.deepEqual(a.sports,['Cheer']);
 assert.deepEqual(a.scoredSports,['Cheer','Cheer']);
 assert.equal(a.sportBonus,.2);
});
test('roster-only participation lists all current sports and accepts supported icon variants',()=>{
 const [a]=combine([],[{...identity,rowId:null,sports:['Football','Baseball','Golf','Tennis']}]);
 assert.deepEqual(a.sports,['Football','Baseball','Golf','Tennis']);
 assert.deepEqual(sportNames(['🏃‍♀️','⚽️','Unknown','Swim']),['Cross Country','Soccer','Swim']);
 assert.deepEqual(Object.keys(sportIcons).flatMap(name=>sportNames([sportIcons[name]])),Object.keys(sportIcons));
});


test('verified preferred name retains both profile IDs and all current sports after reconciliation',()=>{
 const active={...identity,active:true,name:'Sample Student',aliases:['Samuel Student'],sourceIds:['21594e3d-2953-48ae-9748-e58af5f6c3a4'],sports:['Volleyball','Soccer','Tennis','Track & Field'],baselineSports:['Volleyball','Soccer','Tennis']};
 const [a]=combine([chart],[active]);
 assert.deepEqual(a.sports,active.sports);
 assert.deepEqual(a.aliases,['Samuel Student']);
 assert.equal(require('../athlete-roster.js').byId([a],active.sourceIds[0]),a);
 assert.equal(a.sportBonus,.3);
});
test('only the most recent photo per visible badge is selectable',()=>{
 const profile={...chart,sports:['Swim','Soccer','Tennis','Volleyball'],scoredSports:['Swim','Soccer','Tennis']};
 const photo=(sport,sourceYear,digit)=>({...chart,sport,sourceYear,file:digit.repeat(32)+'.webp'});
 const photos=[photo('Swim',2025,'1'),photo('Swim',2026,'2'),photo('Soccer',2025,'3'),photo('Volleyball',2026,'4')];
 for(const list of [photos,photos.slice().reverse()]){
   const shown=choices(profile,[profile],list,[{sport:'Volleyball'},{sport:'Swim'}]);
   assert.equal(shown.length,2);
   assert.equal(shown.find(x=>x.sport==='Swim').sourceYear,2026);
   assert.equal(shown.find(x=>x.sport==='Soccer').sourceYear,2025);
 }
 assert.equal(choices(profile,[profile],[...photos,photo('Swim',2026,'5')],[{sport:'Swim'}]).length,1);
});
