// Read-only audit of a FinalForms roster against the app's public-only assets.
// Never publish the roster CSV, reports, student identifiers, or account data.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const norm = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim();
const grades = {'9':'Fr','10':'So','11':'Jr','12':'Sr'};
const sports = require('../athlete-roster.js');
function parseCSV(input){
  const records=[]; let row=[],field='',quoted=false;
  const t=String(input).replace(/^\uFEFF/,'');
  for(let i=0;i<t.length;i++){
    const ch=t[i];
    if(quoted){if(ch==='"'&&t[i+1]==='"'){field+='"';i++;}else if(ch==='"')quoted=false;else field+=ch;}
    else if(ch==='"'&&!field)quoted=true;
    else if(ch===','){row.push(field);field='';}
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;row.push(field);if(row.some(Boolean))records.push(row);row=[];field='';}
    else field+=ch;
  }
  if(quoted)throw Error('Malformed CSV: unclosed quoted field');
  if(row.length||field){row.push(field);if(row.some(Boolean))records.push(row)}
  if(!records.length)throw Error('Empty CSV');
  const head=records.shift(),required=['School','First Name','Last Name','Gender','Grade','Sports'];
  if(!required.every(k=>head.includes(k)))throw Error('Not a FinalForms students_basic export');
  // Materialize only the minimum data necessary; no address, DOB, phone, email, ID, or eligibility field.
  return records.map(r=>{if(r.length!==head.length)throw Error('Malformed CSV row');const get=k=>r[head.indexOf(k)]||'';return{school:get('School'),name:(get('First Name')+' '+get('Last Name')).trim(),year:grades[get('Grade')],gender:get('Gender'),rawSports:get('Sports').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)};});
}
function registrations(row,schoolYear){
  const keys=new Map(),issues=[];
  for(const entry of row.rawSports){
    const m=entry.match(/^GHS (\d{4}-\d{2}) (Fall|Winter|Spring) (Boys|Girls|Coed) (.+)$/);
    if(!m||m[1]!==schoolYear){issues.push('Unrecognized or out-of-year sport registration');continue;}
    const sport=m[4].replace(/^Swim & Dive$/,'Swim').replace(/^Cheerleading$/,'Cheer').replace(/^Track$/,'Track & Field');
    if(!Object.hasOwn(sports.sportIcons,sport)){issues.push('Unknown sport: '+sport);continue;}
    const key=m[2]+'|'+sport;
    if(keys.has(key))issues.push('Duplicate same-season registration: '+sport);
    else keys.set(key,{season:m[2],sport});
  }
  return{pairs:[...keys.values()],issues};
}
function encode(a){
  return [a.id,a.name,a.year,a.gender,a.overall??null,a.academics??null,a.athleticism??null,a.strength??null,a.gpaRange??null,a.club1000??null,a.sportBonus??null,sports.sportNames(a.scoredSports||a.sports),...['med','vert','broad','pro','dash'].flatMap(k=>[a.tests?.[k]?.value??null,a.tests?.[k]?.score??null]),...['bench','squat','dead','clean'].flatMap(k=>[a.lifts?.[k]?.value??null,a.lifts?.[k]?.score??null])];
}
const equal=(a,b)=>typeof a==='number'&&typeof b==='number'?Math.abs(a-b)<1e-9:JSON.stringify(a)===JSON.stringify(b);
const keyset=a=>JSON.stringify([...a].sort());
function audit({csv,directory,catalog,bundle,live,inventory,schoolYear,assetExists=()=>true}){
  if(!/^\d{4}-\d{2}$/.test(schoolYear))throw Error('Expected school year YYYY-YY');
  const firstYear=Number(schoolYear.slice(0,4));
  const entries=parseCSV(csv).filter(r=>r.school==='GHS'&&r.year);
  const report={schoolYear,ghsRows:entries.length,athletes:0,matched:0,registrationIssues:[],directoryIssues:[],photoIssues:[],photoImports:[],scoreIssues:[],photoInventoryChecked:Array.isArray(inventory),liveScoreChecked:!!live?.ok&&Array.isArray(live.athletes),snapshotRows:bundle.length,liveRows:live?.athletes?.length??null};
  const matched=new Set(), seen=new Set();
  if(report.liveScoreChecked){
    const old=new Map(bundle.map(row=>[row[0],row]));
    const current=new Set();
    for(const a of live.athletes){
      const next=encode(a),prev=old.get(a.id);
      current.add(a.id);
      if(prev){const b=prev.slice();b[11]=sports.sportNames(b[11]);if(b.length!==next.length||b.some((v,i)=>!equal(v,next[i])))report.scoreIssues.push({type:'stale snapshot',name:a.name,rowId:a.id});}
      else report.scoreIssues.push({type:'missing snapshot row',name:a.name,rowId:a.id});
    }
    for(const b of bundle)if(!current.has(b[0]))report.scoreIssues.push({type:'snapshot row absent from live sheet',name:b[1],rowId:b[0]});
  }
  for(const r of entries){
    const {pairs,issues}=registrations(r,schoolYear);
    if(issues.length)report.registrationIssues.push({name:r.name,issues});
    if(!pairs.length)continue;
    report.athletes++;
    const identity=norm(r.name)+'|'+r.year+'|'+r.gender;
    if(seen.has(identity)){report.directoryIssues.push({type:'duplicate export identity',name:r.name});continue;}seen.add(identity);
    const matches=directory.filter(a=>a.year===r.year&&a.gender===r.gender&&[a.name,...(a.aliases||[])].some(n=>norm(n)===norm(r.name)));
    if(matches.length!==1){report.directoryIssues.push({type:matches.length?'ambiguous identity':'missing identity',name:r.name});continue;}
    const a=matches[0];matched.add(a.id);report.matched++;
    const listed=pairs.map(p=>p.sport);
    if(!a.active||keyset(listed)!==keyset(a.rosterSeasons||a.sports||[]))report.directoryIssues.push({type:'participation change',name:a.name,prior:a.rosterSeasons||a.sports||[],current:listed});
    const names=[a.name,...(a.aliases||[])].map(norm);
    for(const sport of new Set(listed)){
      const candidates=catalog.filter(p=>p.id===a.id&&p.year===a.year&&p.gender===a.gender&&norm(p.name)===norm(a.name)&&p.sport===sport);
      const good=candidates.length===1&&/^[a-f0-9]{32}\.webp$/.test(candidates[0].file)&&assetExists(candidates[0].file);
      const sources=(inventory||[]).filter(x=>x.sport===sport&&names.includes(norm(sports.filename(x.name))));
      const newest=Math.max(...sources.map(x=>Number(x.year)));
      const latest=sources.filter(x=>Number(x.year)===newest);
      const isAmbiguous=latest.length>1;
      if(isAmbiguous)report.photoIssues.push({type:'ambiguous named source',name:a.name,sport});
      const needsImport=!good||(Number.isFinite(newest)&&newest>Number(candidates[0].sourceYear||firstYear));
      if(needsImport && latest.length===1 && candidates.length<=1){
        const source=latest[0],sourceName=norm(sports.filename(source.name));
        const otherRosterIdentity=directory.some(b=>b.id!==a.id&&b.active&&(b.sports||[]).includes(sport)&&[b.name,...(b.aliases||[])].some(n=>norm(n)===sourceName));
        const otherExportIdentity=entries.some(b=>b!==r&&norm(b.name)===sourceName&&registrations(b,schoolYear).pairs.some(p=>p.sport===sport));
        if(otherRosterIdentity||otherExportIdentity)report.photoIssues.push({type:'photo identity ambiguous across athletes',name:a.name,sport});
        else report.photoImports.push({athleteId:a.id,name:a.name,sport,source:{name:source.name,year:Number(source.year),...(source.id?{id:source.id}:{})},action:good?'replace with newer portrait':'add portrait'});
      }
      if(!good)report.photoIssues.push({type:candidates.length>1?'duplicate approved portrait':'missing approved portrait',name:a.name,sport,latestSourceYear:Number.isFinite(newest)?newest:null});
      else if(Number.isFinite(newest)&&newest>Number(candidates[0].sourceYear||firstYear))report.photoIssues.push({type:'newer source available',name:a.name,sport,latestSourceYear:newest});
      else if(Number(candidates[0].sourceYear||firstYear)<firstYear)report.photoIssues.push({type:'prior-season fallback',name:a.name,sport});
    }
    if(report.liveScoreChecked){
      const rows=live.athletes.filter(x=>x.year===a.year&&x.gender===a.gender&&names.includes(norm(x.name)));
      const verified=rows.filter(x=>x.id===a.rowId||x.athleteId===a.id);
      const score=verified.length===1?verified[0]:rows.length===1?rows[0]:null;
      if(!score)report.scoreIssues.push({type:rows.length?'ambiguous training row':'no training row (profile only)',name:a.name});
      else {
        const seasons=new Set(pairs.map(p=>p.season)),expected=Math.min(3,seasons.size)*.1;
        if(Math.abs((score.sportBonus??0)-expected)>1e-9)report.scoreIssues.push({type:'season bonus mismatch',name:a.name,expected,actual:score.sportBonus});
        if(score.overall!=null&&[score.academics,score.athleticism,score.strength].every(Number.isFinite)&&Number.isFinite(score.sportBonus)&&Math.abs(score.overall-((score.academics+score.athleticism+score.strength)/3+score.sportBonus))>1e-7)report.scoreIssues.push({type:'overall formula mismatch',name:a.name});
      }
    }
  }
  for(const a of directory)if(a.active&&!matched.has(a.id))report.directoryIssues.push({type:'active in app, absent from current roster',name:a.name});
  return report;
}
if(require.main===module){
  try{
    const [csvPath,schoolYear,out,livePath,inventoryPath]=process.argv.slice(2);
    if(!csvPath||!schoolYear||!out)throw Error('Usage: node scripts/roster-audit.cjs roster.csv YYYY-YY /private/report.json [public-live.json] [photo-inventory.json]');
    const root=path.resolve(__dirname,'..'),w={};const load=p=>vm.runInNewContext(fs.readFileSync(path.join(root,p),'utf8'),{window:w});
    load('athlete-data/portraits/catalog.js');load('athlete-data/directory.js');
    for(const name of fs.readdirSync(path.join(root,'athlete-data')).filter(x=>/^(fe)?male-(sr|jr|so|fr)(-\d+)?\.js$/.test(x)))load('athlete-data/'+name);
    const read=p=>p?JSON.parse(fs.readFileSync(p,'utf8')):undefined;
    const report=audit({csv:fs.readFileSync(csvPath,'utf8'),directory:w.GLOBE_ATHLETE_ROSTER,catalog:w.GLOBE_APPROVED_PHOTOS,bundle:w.ATHLETE_CHUNKS||[],live:read(livePath),inventory:read(inventoryPath),schoolYear,assetExists:f=>fs.existsSync(path.join(root,'athlete-data','portraits',f))});
    const dest=path.resolve(out);if(dest===root||dest.startsWith(root+path.sep))throw Error('Audit report must be written outside the public repository');
    fs.writeFileSync(dest,JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({athletes:report.athletes,matched:report.matched,registrationIssues:report.registrationIssues.length,directoryIssues:report.directoryIssues.length,photoIssues:report.photoIssues.length,photoImports:report.photoImports.length,scoreIssues:report.scoreIssues.length,photoInventoryChecked:report.photoInventoryChecked,liveScoreChecked:report.liveScoreChecked}));
  }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={parseCSV,registrations,audit,encode};
