// The school maintains the athlete list. A photo and a score row are optional.
(function(root){
 'use strict';
 const key=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}]/gu,'');
 const validId=id=>/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
 const validName=name=>typeof name==='string'&&name.length<=100&&/^[\p{L}][\p{L}\p{M}’'. -]+ [\p{L}][\p{L}\p{M}’'. -]*$/u.test(name);
 // The current-year roster is the participation source. Scores and the official bonus
 // still come from the training chart. Photos never determine participation.
 const sportIcons={
   Football:'🏈',Volleyball:'🏐','Cross Country':'🏃',Swim:'🏊',Cheer:'📣',Esports:'🎮',
   Basketball:'🏀',Wrestling:'🤼',Soccer:'⚽',Pom:'💃',Baseball:'⚾',Softball:'🥎',
   'Track & Field':'👟',Tennis:'🎾',Golf:'⛳'
 };
 const sportsByIcon=new Map(Object.entries(sportIcons).map(([name,icon])=>[icon,name]));
 function sportNames(values){
   if(!Array.isArray(values))return [];
   return values.map(value=>{
     const s=String(value||'').trim().replace(/[\uFE0E\uFE0F]/g,'');
     if(s==='🏃‍♂'||s==='🏃‍♀')return 'Cross Country';
     return sportsByIcon.get(s)||(Object.hasOwn(sportIcons,s)?s:'');
   }).filter(Boolean);
 }
 function filename(value){
   const stem=String(value).normalize('NFC').replace(/\.(jpe?g|webp|png|heic)$/i,'')
     .replace(/^\d{5}\s+/,'').trim();
   const parts=stem.split(',').map(s=>s.trim());
   if(parts.length>2||parts.some(s=>!s))return '';
   const name=parts.reverse().join(' ').replace(/\s+/g,' ');
   if(!validName(name)||/\b(edited|copy|photo|image|untitled|team|group|unknown|squad|img|dsc)\b/i.test(name))return '';
   return name;
 }
 function link(row,a){
   if(row.athleteId)return row.athleteId===a.id;
   return !!a.rowId&&a.rowId===row.id&&key(a.name)===key(row.name)&&a.year===row.year&&a.gender===row.gender;
 }
 function byId(rows,id){
   return id&&rows.find(a=>a.id===id||a.athleteId===id||a.sourceIds?.includes(id));
 }
 function bestResults(primary,other){
   const merged={...primary,combined:true};
   if(other.academics!=null&&(primary.academics==null||other.academics>primary.academics))
     merged.gpaRange=other.gpaRange;
   for(const k of ['academics','athleticism','strength','club1000']){
     if(other[k]!=null&&(primary[k]==null||other[k]>primary[k]))merged[k]=other[k];
   }
   for(const group of ['tests','lifts']){
     merged[group]={...primary[group]};
     for(const [k,entry] of Object.entries(other[group]||{})){
       const v=merged[group][k]?.value;
       if(entry?.value!=null&&(v==null||(['dash','pro'].includes(k)?entry.value<v:entry.value>v)))
         merged[group][k]=entry;
     }
   }
   const parts=[merged.academics,merged.athleticism,merged.strength];
   if(parts.every(Number.isFinite)&&Number.isFinite(merged.sportBonus))
     merged.overall=parts.reduce((sum,n)=>sum+n,0)/3+merged.sportBonus;
   return merged;
 }
 // Only consolidate reviewed pairs, with a separate check for the older bundled snapshot.
 function reviewedRows(rows,roster,snapshot){
   let result=rows.slice();
   for(const [id,otherId,year,best] of [
     ['female-102','female-117','So',true],
     ['male-157','male-222','So',false]
   ]){
     const a=roster.find(x=>x.rowId===id);
     if(!a||!validId(a.id))continue;
     const pair=result.filter(r=>r.name===a.name&&r.gender===a.gender);
     if(pair.length!==2)continue;
     // Current snapshots carry live row IDs. Older cached snapshots used a reviewed legacy pair.
     const primary=pair.find(r=>r.id===id&&r.year===a.year)||
       (snapshot&&best?pair.find(r=>r.id==='female-107'&&r.year===a.year):null);
     const other=pair.find(r=>r.id===otherId&&r.year===year)||
       (snapshot&&best?pair.find(r=>r.id==='female-120'&&r.year===year):null);
     if(!primary||!other||pair.some(r=>r.athleteId&&r.athleteId!==a.id))continue;
     const combined=best?bestResults(primary,other):primary;
     result=result.filter(r=>r!==other).map(r=>r===primary?{...combined,sourceIds:[other.id]}:r);
   }
   return result;
 }
 function participation(a,row,snapshot){
   if(typeof a.active!=='boolean')return row.sports||[];
   let sports=[...new Set(sportNames(a.sports))];
   // The roster is authoritative at import. Honor subsequent approved chart updates
   // without reintroducing old, unchanged chart sports or changing the official score.
   if(!snapshot&&Array.isArray(a.baselineSports)){
     const baseline=new Set(sportNames(a.baselineSports));
     const now=new Set(sportNames(row.scoredSports||row.sports));
     sports=sports.filter(s=>!baseline.has(s)||now.has(s));
     for(const s of now)if(!baseline.has(s)&&!sports.includes(s))sports.push(s);
   }
   return sports;
 }
 function combine(rows,roster,snapshot=false){
   // Missing strength is unavailable, never a zero. Raw performances remain valid.
   rows=rows.map(row=>{
     if(Array.isArray(row.sports)){
       const seasons=sportNames(row.scoredSports||row.sports);
       row={...row,sports:[...new Set(seasons)],scoredSports:seasons};
     }
     // The sheet's blank formula-ready rows may report 0 academics and 1 athleticism.
     // Neither is a recorded score. Keep verified sport bonus, but never rank an empty profile.
     const hasResult=group=>Object.values(group||{}).some(m=>m?.value!=null);
     if(row.gpaRange==null&&row.strength==null&&row.overall==null&&
        !hasResult(row.tests)&&!hasResult(row.lifts)){
       row={...row,academics:null,athleticism:null,strength:null,overall:null,club1000:null};
     }
     if(row.rosterOnly||row.strength!=null)return row;
     const lifts=Object.fromEntries(Object.entries(row.lifts||{}).map(([k,v])=>[k,{...v,score:null}]));
     return {...row,strength:null,overall:null,lifts};
   });
   if(!roster?.length)return rows.slice();
   rows=reviewedRows(rows,roster,snapshot);
   const result=rows.slice(),seen=new Set();
   for(const a of roster){
     if(!validId(a.id)||!validName(a.name)||seen.has(a.id)||!Array.isArray(a.sports)||
        !a.sports.every(s=>typeof s==='string'&&/^[a-z &-]{2,40}$/i.test(s)))continue;
     seen.add(a.id);
     const matches=rows.filter(r=>key(r.name)===key(a.name)||r.athleteId===a.id);
     const verified=matches.filter(r=>link(r,a)||(!r.athleteId&&matches.length===1&&
       key(r.name)===key(a.name)&&r.year===a.year&&r.gender===a.gender));
     if(verified.length===1&&(matches.length===1||verified[0].athleteId===a.id)){
       const r=verified[0],i=rows.indexOf(r);
       if(!result[i].athleteId||result[i].athleteId===a.id)
         result[i]={...r,athleteId:a.id,sports:participation(a,r,snapshot),currentRoster:a.active===true,aliases:a.aliases||[],sourceIds:[...new Set([...(r.sourceIds||[]),...(a.sourceIds||[])])]};
     }else if(!matches.length&&a.active!==false){
       result.push({id:a.id,athleteId:a.id,name:a.name,rosterOnly:true,
         year:['Fr','So','Jr','Sr'].includes(a.year)?a.year:'',
         gender:['Male','Female'].includes(a.gender)?a.gender:'',
         sports:[...new Set(sportNames(a.sports))],currentRoster:a.active===true,aliases:a.aliases||[],sourceIds:a.sourceIds||[],
         lifts:{},tests:{}});
     }
   }
   return result;
 }
 // Keep the complete registration list for staff. When it exceeds the three
 // profile slots, prefer the chart's current seasonal choices.
 function profileSports(a){
   const active=[...new Set(sportNames(a.sports))];
   if(active.length<=3)return active;
   const onChart=sportNames(a.scoredSports).filter(s=>active.includes(s));
   return [...new Set([...onChart,...active])].slice(0,3);
 }
 const api={profileSports,sportIcons,sportNames,key,filename,validName,validId,byId,combine};
 if(typeof module!=='undefined')module.exports=api;else root.AthleteRoster=api;
})(globalThis);
