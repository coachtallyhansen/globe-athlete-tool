const {test}=require('node:test');
const assert=require('node:assert/strict');
const {combine,sportNames,sportIcons}=require('../athlete-roster.js');
const {choices}=require('../profile-photos.js');
const identity={id:'15241b00-1341-433e-97c6-6db5b87d7ef7',rowId:'female-20',name:'Sample Student',year:'Sr',gender:'Female',sports:['Swim']};
const chart={id:identity.rowId,name:identity.name,year:identity.year,gender:identity.gender,sports:['🏐','⚽','🎾'],strength:3,sportBonus:.3};
test('photo choices are independent of chart sports, filters and bonuses',()=>{
 const [a]=combine([chart],[identity]);
 assert.deepEqual(a.sports,['Volleyball','Soccer','Tennis']);
 assert.equal(a.sportBonus,.3);
 assert.deepEqual(a.scoredSports,a.sports);
 const photos=choices(a,[a],[{...identity,sport:'Swim',file:'0'.repeat(32)+'.webp'}],[{sport:'Volleyball'}]);
 assert.deepEqual(photos.map(p=>p.sport),['Swim','Volleyball']);
 assert.deepEqual(chart.sports,['🏐','⚽','🎾']);
 assert.deepEqual(combine([{...chart,sports:[]}],[identity])[0].sports,[]);
 assert.deepEqual(combine([{...chart,id:'female-22'}],[identity],true)[0].sports,a.sports);
});
test('seasonal repeats keep their bonus but display one badge',()=>{
 const [a]=combine([{...chart,sports:['📣','📣'],sportBonus:.2}],[]);
 assert.deepEqual(a.sports,['Cheer']);
 assert.deepEqual(a.scoredSports,['Cheer','Cheer']);
 assert.equal(a.sportBonus,.2);
});
test('roster-only participation caps at three and accepts supported icon variants',()=>{
 const [a]=combine([],[{...identity,rowId:null,sports:['Football','Baseball','Golf','Tennis']}]);
 assert.deepEqual(a.sports,['Football','Baseball','Golf']);
 assert.deepEqual(sportNames(['🏃‍♀️','⚽️','Unknown','Swim']),['Cross Country','Soccer','Swim']);
 assert.deepEqual(Object.keys(sportIcons).flatMap(name=>sportNames([sportIcons[name]])),Object.keys(sportIcons));
});
