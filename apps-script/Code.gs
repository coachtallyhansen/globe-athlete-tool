const SOURCE_SHEETS=[{name:'Athlete Metrics (Male)',gender:'Male'},{name:'Athlete Metrics (Female)',gender:'Female'}];
const VALID_YEARS=new Set(['Sr','Jr','So','Fr']);
const ACCOUNTS_SHEET='Web App Accounts',SCORE_LOG_SHEET='Web App Score Log',PENDING_SCORE_SHEET='Web App Pending Scores';
const ALLOWED_DOMAIN='globeschools.org',PUBLIC_CACHE_KEY='public-payload-v8',CACHE_SECONDS=30;
const SEASONS=['Previous Year','Fall','Winter','Spring','Summer'];
const ACCOUNT_COL={email:0,sub:1,athleteName:2,gender:3,primarySport:4,role:5,status:6,updatedAt:7};
const PENDING_COL={id:0,submittedAt:1,studentEmail:2,athleteName:3,gender:4,athleteId:5,metricKey:6,metricLabel:7,season:8,proposedValue:9,status:10,reviewedAt:11,reviewedBy:12,reviewNote:13,appliedOld:14,appliedNew:15};
const SPORT_MAP={'🏈':'Football','🏐':'Volleyball','🏃':'Cross Country','🏊':'Swim','📣':'Cheer','🎮':'Esports','🏀':'Basketball','🤼':'Wrestling','⚽':'Soccer','💃':'Pom','⚾':'Baseball','🥎':'Softball','👟':'Track & Field','🎾':'Tennis','⛳':'Golf'};
const COL={athlete:0,year:1,bodyweight:4,fallSport:5,winterSport:6,springSport:7,overall:8,academics:9,gpa:10,athleticism:61,totalWeight:162,strength:163};
const METRICS={
  med:{label:'Med Ball Toss',unit:'ft',raws:[11,13,15,17,19],timed:false},vert:{label:'Vertical Jump',unit:'in',raws:[21,23,25,27,29],timed:false},broad:{label:'Broad Jump',unit:'in',raws:[31,33,35,37,39],timed:false},
  pro:{label:'Pro Agility',unit:'sec',raws:[41,43,45,47,49],timed:true},dash:{label:'40 Yard Dash',unit:'sec',raws:[51,53,55,57,59],timed:true},bench:{label:'Bench Press',unit:'lb',raws:[64,69,74,79,84],timed:false},
  squat:{label:'Back Squat',unit:'lb',raws:[89,94,99,104,109],timed:false},dead:{label:'Deadlift',unit:'lb',raws:[114,119,124,129,134],timed:false},clean:{label:'Clean',unit:'lb',raws:[139,144,149,154,159],timed:false}
};

function doGet(e){try{if(e&&e.parameter&&e.parameter.mode==='health')return json_({ok:true,service:'Globe Athlete Public Data',version:'v11-school-sessions'});return json_(buildPublicPayload_())}catch(err){return json_({ok:false,error:msg_(err),generatedAt:new Date().toISOString()})}}
function doPost(e){try{
  const b=parseBody_(e),action=String(b.action||'').trim();if(!action)return json_({ok:false,code:'MISSING_ACTION',error:'Missing action.'});
  const token=String(b.appSession||'').trim();
  if(action==='logout'){revokeAppSession_(token);return json_({ok:true})}
  const claims=token?verifyAppSession_(token):verifyToken_(b.idToken),ss=getSpreadsheet_();
  // A durable session can never recreate a deleted account. Always recheck the account's current role and status.
  const a=token?resolveAccount_(ss,claims,false):resolveGoogleAccount_(ss,claims);
  if(!a.ok){if(token)revokeAppSession_(token);return json_(a)}
  if(token&&String(claims.role||'').toLowerCase()!==String(a.role||'').toLowerCase()){revokeAppSession_(token);throw authError_('SESSION_EXPIRED','Your access changed. Sign in again.')}
  if(action==='session'){
    const result={ok:true,role:a.role,email:claims.email,athlete:a.athlete?sessionAthlete_(a.athlete,a.primarySport):null};
    if(token){
      result.sessionExpiresAt=claims.expiresAt;result.remember=claims.remember;
    }else Object.assign(result,issueAppSession_(claims,a.role,b.remember===true&&isStudent_(a.role)));
    return json_(result);
  }
  if(action==='setPrimarySport'){if(!a.athlete)return json_({ok:false,code:'NO_ATHLETE',error:'This account is not linked to an athlete.'});const s=String(b.sport||'').trim();if(!s||!a.athlete.sports.includes(s))return json_({ok:false,code:'INVALID_SPORT',error:'Choose one of the sports assigned to this athlete.'});updatePrimarySport_(a.sheet,a.rowNumber,s);CacheService.getScriptCache().remove(PUBLIC_CACHE_KEY);return json_({ok:true,primarySportIcon:s,primarySport:sportName_(s),athlete:sessionAthlete_(a.athlete,s)})}
  if(action==='coachProfileReview'){if(!isCoach_(a.role))return json_(forbiddenCoach_());return json_(coachProfileReview_(ss))}
  if(action==='coachScoreContext'){if(!isCoach_(a.role))return json_(forbiddenCoach_());return json_(coachContext_(ss,b))}
  if(action==='coachUpdateScore'){if(!isCoach_(a.role))return json_(forbiddenCoach_());return json_(coachUpdate_(ss,b,claims))}
  if(action==='studentSportContext'){if(!isStudent_(a.role)||!a.athlete)return json_(forbiddenStudent_());return json_(studentSportContext_(ss,a))}
  if(action==='studentSubmitSport'){if(!isStudent_(a.role)||!a.athlete)return json_(forbiddenStudent_());return json_(studentSubmitSport_(ss,a,b,claims))}
  if(action==='studentMySportSubmissions'){if(!isStudent_(a.role)||!a.athlete)return json_(forbiddenStudent_());return json_(mySubmissions_(ss,a,claims,true))}
  if(action==='studentScoreContext'){if(!isStudent_(a.role)||!a.athlete)return json_(forbiddenStudent_());return json_(studentContext_(ss,a,b))}
  if(action==='studentSubmitScore'){if(!isStudent_(a.role)||!a.athlete)return json_(forbiddenStudent_());return json_(studentSubmit_(ss,a,b,claims))}
  if(action==='studentMySubmissions'){if(!isStudent_(a.role)||!a.athlete)return json_(forbiddenStudent_());return json_(mySubmissions_(ss,a,claims))}
  if(action==='coachPendingScores'){if(!isCoach_(a.role))return json_(forbiddenCoach_());return json_(pendingScores_(ss))}
  if(action==='coachReviewSubmission'){if(!isCoach_(a.role))return json_(forbiddenCoach_());return json_(reviewSubmission_(ss,b,claims))}
  return json_({ok:false,code:'UNKNOWN_ACTION',error:'Unknown action.'});
}catch(err){return json_({ok:false,code:err&&err.authCode||'SERVER_ERROR',error:msg_(err)})}}
function forbiddenCoach_(){return{ok:false,code:'FORBIDDEN',error:'Coach access required.'}}function forbiddenStudent_(){return{ok:false,code:'FORBIDDEN',error:'Student athlete access required.'}}function msg_(e){return String(e&&e.message?e.message:e)}
function parseBody_(e){const t=e&&e.postData&&e.postData.contents?e.postData.contents:'';if(!t)return{};try{return JSON.parse(t)}catch(_){throw new Error('Invalid request body.')}}
function getSpreadsheet_(){const id=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');if(!id)throw new Error('Missing Script Property: SPREADSHEET_ID');return SpreadsheetApp.openById(id)}
// Google verifies the ID token at initial sign-in; subsequent actions use our revocable app session.
function authError_(code,message){const err=new Error(message);err.authCode=code;return err}
function verifyToken_(token){
  token=String(token||'').trim();if(!token)throw authError_('AUTH_REQUIRED','Please sign in with your district Google account.');
  const cid=String(PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID')||'').trim();
  if(!cid)throw new Error('Google sign-in is not configured.');
  const r=UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token='+encodeURIComponent(token),{muteHttpExceptions:true});
  if(r.getResponseCode()!==200){
    if([400,401,403].includes(r.getResponseCode()))throw authError_('GOOGLE_TOKEN_INVALID','Google sign-in has expired or could not be verified. Please sign in again.');
    throw new Error('Google sign-in is temporarily unavailable. Please try again shortly.');
  }
  const c=JSON.parse(r.getContentText()),email=String(c.email||'').trim().toLowerCase(),hd=String(c.hd||'').trim().toLowerCase(),sub=String(c.sub||'').trim();
  if(String(c.aud||'')!==cid||!['accounts.google.com','https://accounts.google.com'].includes(String(c.iss||''))||!sub)throw authError_('GOOGLE_TOKEN_INVALID','Google sign-in was not issued for this app. Please sign in again.');
  if(!(c.email_verified===true||String(c.email_verified).toLowerCase()==='true')||!email.endsWith('@'+ALLOWED_DOMAIN)||hd!==ALLOWED_DOMAIN)throw authError_('DISTRICT_ACCOUNT_REQUIRED','Please choose your @'+ALLOWED_DOMAIN+' student or staff account.');
  if(!Number(c.exp)||Number(c.exp)*1000<=Date.now())throw authError_('GOOGLE_TOKEN_INVALID','Google sign-in has expired. Please sign in again.');
  return{email,sub};
}

// Only a hash of each opaque app session is stored, never the bearer token. Sessions have
// fixed expirations; every authenticated request re-checks the private account sheet.
const SESSION_PREFIX='GLOBE_SESSION_V1:',SESSION_SHARED_MS=12*60*60*1000,SESSION_TRUSTED_MS=7*24*60*60*1000,SESSION_DEVICE_LIMIT=4;
function sessionKey_(token){
  if(!/^[a-f0-9]{64}$/.test(token))return '';
  const bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,token,Utilities.Charset.UTF_8);
  return SESSION_PREFIX+bytes.map(n=>('0'+((n+256)%256).toString(16)).slice(-2)).join('');
}
function verifyAppSession_(token){
  const key=sessionKey_(token),props=PropertiesService.getScriptProperties();
  const raw=key&&props.getProperty(key);let c=null;try{if(raw)c=JSON.parse(raw)}catch(_){}
  if(!c||!c.sub||!String(c.email||'').endsWith('@'+ALLOWED_DOMAIN)||!Number.isFinite(c.expiresAt)||Date.now()>=c.expiresAt){
    if(key&&raw)props.deleteProperty(key);
    throw authError_('SESSION_EXPIRED','Your sign-in expired. Please sign in again.');
  }
  return c;
}
function revokeAppSession_(token){const key=sessionKey_(String(token||''));if(key)PropertiesService.getScriptProperties().deleteProperty(key)}
function issueAppSession_(claims,role,remember){
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const now=Date.now(),props=PropertiesService.getScriptProperties(),all=props.getProperties(),mine=[];
    // Purge expired session entries; leave all other project properties untouched.
    Object.keys(all).filter(k=>k.startsWith(SESSION_PREFIX)).forEach(k=>{
      let c=null;try{c=JSON.parse(all[k])}catch(_){}
      if(!c||!Number.isFinite(c.expiresAt)||c.expiresAt<=now)props.deleteProperty(k);
      else if(c.sub===claims.sub)mine.push({key:k,issuedAt:c.issuedAt});
    });
    mine.sort((a,b)=>a.issuedAt-b.issuedAt);
    while(mine.length>=SESSION_DEVICE_LIMIT)props.deleteProperty(mine.shift().key);
    let token,key;do{token=(Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,'').toLowerCase();key=sessionKey_(token)}while(!key||props.getProperty(key));
    const expiresAt=now+(remember?SESSION_TRUSTED_MS:SESSION_SHARED_MS);
    props.setProperty(key,JSON.stringify({email:claims.email,sub:claims.sub,role,issuedAt:now,expiresAt,remember:!!remember}));
    return{appSession:token,sessionExpiresAt:expiresAt,remember:!!remember};
  }finally{lock.releaseLock()}
}

function getAccountsSheet_(ss){let sh=ss.getSheetByName(ACCOUNTS_SHEET);if(!sh){sh=ss.insertSheet(ACCOUNTS_SHEET);sh.getRange(1,1,1,8).setValues([['Email','Google Sub','Athlete Name','Gender','Primary Sport','Role','Status','Updated At']]);sh.setFrozenRows(1)}return sh}
function resolveGoogleAccount_(ss,c){const lock=LockService.getScriptLock();lock.waitLock(10000);try{return resolveAccount_(ss,c,true)}finally{lock.releaseLock()}}
function resolveAccount_(ss,c,allowAutoLink=true){const sh=getAccountsSheet_(ss),v=sh.getDataRange().getValues();for(let r=1;r<v.length;r++){const row=v[r];if(String(row[0]||'').trim().toLowerCase()!==c.email)continue;const status=String(row[6]||'Active').trim();if(/^(disabled|inactive|blocked)$/i.test(status))return{ok:false,code:'ACCOUNT_DISABLED',error:'This web app account is disabled.'};const sub=String(row[1]||'').trim();if((!allowAutoLink&&!sub)||(sub&&sub!==c.sub))return{ok:false,code:'ACCOUNT_MISMATCH',error:'This email is linked to a different Google account.'};if(!sub&&c.sub)sh.getRange(r+1,2).setValue(c.sub);const role=String(row[5]||'Student').trim()||'Student',name=String(row[2]||'').trim(),gender=String(row[3]||'').trim(),primary=String(row[4]||'').trim(),ath=name?findAthlete_(ss,name,gender):null;if(/^student$/i.test(role)&&!ath)return{ok:false,code:'ATHLETE_NOT_FOUND',error:'Your account is linked, but the athlete record could not be found.'};return{ok:true,role,athlete:ath,primarySport:primary,sheet:sh,rowNumber:r+1}}
  if(!allowAutoLink)return{ok:false,code:'ACCOUNT_NOT_LINKED',error:'This account is no longer linked. Please contact athletics.'};
  const ath=autoMatch_(ss,c.email);if(!ath)return{ok:false,code:'ACCOUNT_NOT_LINKED',error:'Your district account is not linked to an athlete profile yet.',email:c.email};const rn=sh.getLastRow()+1;sh.getRange(rn,1,1,8).setValues([[c.email,c.sub,ath.name,ath.gender,'','Student','Active',new Date()]]);return{ok:true,role:'Student',athlete:ath,primarySport:'',sheet:sh,rowNumber:rn}}
function isCoach_(r){return/^(coach|admin)$/i.test(String(r||'').trim())}function isStudent_(r){return/^student$/i.test(String(r||'').trim())}
function emailLocal_(name){const p=String(name||'').trim().split(/\s+/).filter(Boolean),clean=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');return p.length<2?'':clean(p[0])+'.'+clean(p[p.length-1])}
function autoMatch_(ss,email){const local=String(email||'').split('@')[0].toLowerCase(),m=[];SOURCE_SHEETS.forEach(s=>{const sh=ss.getSheetByName(s.name);if(!sh)return;const v=sh.getDataRange().getValues();for(let r=5;r<v.length;r++){const row=v[r],name=String(row[0]||'').trim(),yr=String(row[1]||'').trim();if(name&&VALID_YEARS.has(yr)&&emailLocal_(name)===local)m.push(athleteFromRow_(s,row,r))}});return m.length===1?m[0]:null}
function sports_(row){return[COL.fallSport,COL.winterSport,COL.springSport].map(i=>String(row[i]||'').trim()).filter(x=>x&&Object.prototype.hasOwnProperty.call(SPORT_MAP,x))}
function athleteFromRow_(s,row,r){return{id:`${s.gender.toLowerCase()}-${r+1}`,name:String(row[0]||'').trim(),year:String(row[1]||'').trim(),gender:s.gender,sports:sports_(row)}}
function findAthlete_(ss,name,gender){name=String(name||'').trim().toLowerCase();gender=String(gender||'').trim().toLowerCase();for(const s of SOURCE_SHEETS){if(gender&&s.gender.toLowerCase()!==gender)continue;const sh=ss.getSheetByName(s.name);if(!sh)continue;const v=sh.getDataRange().getValues();for(let r=5;r<v.length;r++){if(String(v[r][0]||'').trim().toLowerCase()===name&&VALID_YEARS.has(String(v[r][1]||'').trim()))return athleteFromRow_(s,v[r],r)}}return null}
function sessionAthlete_(a,p){const sports=a.sports||[],primary=p&&sports.includes(p)?p:'';return{id:a.id,name:a.name,year:a.year,gender:a.gender,sports,sportNames:sports.map(sportName_),primarySportIcon:primary||null,primarySport:primary?sportName_(primary):null}}
function updatePrimarySport_(sh,r,s){sh.getRange(r,5).setValue(s);sh.getRange(r,8).setValue(new Date())}

// Coach-only, read-only account audit. Never returns email, Google Sub, or scores.
function coachProfileReview_(ss){
  const roster=[];
  SOURCE_SHEETS.forEach(s=>{const sh=ss.getSheetByName(s.name);if(!sh)throw new Error('Missing sheet: '+s.name);const v=sh.getDataRange().getValues();for(let r=5;r<v.length;r++){if(v[r][0]&&VALID_YEARS.has(String(v[r][1]||'').trim()))roster.push(athleteFromRow_(s,v[r],r));}});
  const sh=ss.getSheetByName(ACCOUNTS_SHEET),values=sh?sh.getDataRange().getValues():[],issues=[];
  const norm=x=>String(x||'').trim().replace(/\s+/g,' ').toLowerCase();
  let checked=0;
  for(let r=1;r<values.length;r++){
    const row=values[r];if(row.every(x=>x===''))continue;checked++;
    const name=String(row[2]||'').trim(),gender=String(row[3]||'').trim(),role=String(row[5]||'Student').trim();
    const add=type=>issues.push({row:r+1,type,athleteName:name});
    if(!name){if(/^student$/i.test(role))add('Account has no linked athlete');continue;}
    const matches=roster.filter(a=>norm(a.name)===norm(name)&&(!gender||norm(a.gender)===norm(gender)));
    if(!matches.length)add('Account-link name/gender mismatch');
    else if(matches.length>1)add('Account link matches multiple roster records');
    else{const p=String(row[4]||'').trim();if(p&&!matches[0].sports.includes(p))add('Saved primary sport not on roster');}
    if(values.filter((other,i)=>i>0&&norm(other[0])&&norm(other[0])===norm(row[0])).length>1)add('Duplicate account email');
  }
  let scoreAudit;try{scoreAudit=scoringAudit_(ss)}catch(err){scoreAudit={ok:false,error:msg_(err)}}
  return{ok:true,accountsChecked:checked,issues,scoreAudit,generatedAt:new Date().toISOString()};
}


// Coach-only scoring audit. Returns issue labels and cell coordinates, never GPA,
// bodyweight, individual raw scores, or account identifiers. No writes.
function scoringAudit_(ss){
  const issues=[], counts={missingFormula:0,formulaMismatch:0,invalidRating:0,missingWeight:0,academicReview:0,clubMismatch:0,scaleIssue:0};
  let athletesChecked=0, ratingCellsChecked=0;
  const cols=Object.keys(METRICS).flatMap(key=>METRICS[key].raws.map((raw,k)=>({raw,score:raw+1,metric:METRICS[key],label:METRICS[key].label+' / '+SEASONS[k]})));
  const colName=n=>{let out='';for(n++;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out};
  const norm=f=>String(f||'').replace(/\s+/g,'').toUpperCase();
  SOURCE_SHEETS.forEach(s=>{
    const sh=ss.getSheetByName(s.name);if(!sh)throw new Error('Missing sheet: '+s.name);
    const range=sh.getDataRange(),v=range.getValues(),f=range.getFormulasR1C1();
    const roster=[];for(let r=5;r<v.length;r++)if(String(v[r][0]||'').trim()&&VALID_YEARS.has(String(v[r][1]||'').trim()))roster.push(r);
    const majority=new Map();
    [COL.academics,...cols.map(t=>t.score)].forEach(c=>{
      const freq=new Map();roster.forEach(r=>{const x=norm(f[r][c]);if(x)freq.set(x,(freq.get(x)||0)+1)});
      const sorted=[...freq.entries()].sort((a,b)=>b[1]-a[1]);if(sorted.length)majority.set(c,sorted[0][0]);
    });
    const flag=(r,type,label)=>{counts[type]++;let issue=issues.find(x=>x.gender===s.gender&&x.row===r+1);if(!issue){issue={gender:s.gender,row:r+1,athleteName:String(v[r][0]||'').trim(),flags:[]};issues.push(issue)}issue.flags.push(label)};
    for(const r of roster){
      athletesChecked++;const row=v[r],ff=f[r];
      for(const t of cols){
        ratingCellsChecked++;const formula=norm(ff[t.score]),cell=colName(t.score)+(r+1);
        if(!formula)flag(r,'missingFormula','Missing rating formula: '+t.label+' ('+cell+')');
        else if(majority.has(t.score)&&formula!==majority.get(t.score))flag(r,'formulaMismatch','Rating formula differs from the column standard: '+t.label+' ('+cell+')');
        if(validPerf_(row[t.raw],t.metric.timed)!==null){const n=score_(row[t.score]);if(n===null||!Number.isInteger(n)||n<1||n>5)flag(r,'invalidRating','Recorded test has no valid 1–5 rating: '+t.label+' ('+cell+')');}
      }
      const best=['bench','squat','dead','clean'].map(k=>bestMetric_(row,METRICS[k])).filter(Boolean);
      if(best.length&&!(Number(row[4])>0))flag(r,'missingWeight','Bodyweight missing — strength ratings need review');
      const academic=norm(ff[COL.academics]);
      if(!academic)flag(r,'academicReview',typeof row[COL.gpa]==='number'?'Academic rating is not a formula':'Academic rating requires GPA review');
      else if(majority.has(COL.academics)&&academic!==majority.get(COL.academics))flag(r,'academicReview','Academic formula differs from the column standard');
      const expected=best.map(x=>x.value).sort((a,b)=>b-a).slice(0,3).reduce((sum,x)=>sum+x,0);
      if(Math.abs((Number(row[COL.totalWeight])||0)-expected)>0.001||!ff[COL.totalWeight])flag(r,'clubMismatch','Weight club total does not match the best three recorded lifts');
    }
    if(s.gender==='Female'){
      const header=v.findIndex((row,r)=>r>5&&String(row[COL.totalWeight]||'').trim().toUpperCase()==='WEIGHT');
      if(header<0||v[header+8]?.[COL.totalWeight]!==182){counts.scaleIssue++;issues.push({gender:s.gender,row:header>=0?header+9:null,athleteName:'Scoring scale',flags:['Female highest bodyweight cutoff must be numeric 182']});}
    }
  });
  return{ok:true,athletesChecked,ratingCellsChecked,counts,issues};
}

function metricTarget_(b){const key=String(b.metric||'').trim(),season=String(b.season||'').trim(),def=METRICS[key],si=SEASONS.indexOf(season);if(!def)throw new Error('Unknown metric.');if(si<0)throw new Error('Unknown season.');return{key,season,def,rawIndex:def.raws[si]}}
function athleteLoc_(ss,b){const id=String(b.athleteId||'').trim(),name=String(b.athleteName||'').trim(),gender=String(b.gender||'').trim(),m=id.match(/^(male|female)-(\d+)$/i);if(m){const g=m[1].toLowerCase()==='male'?'Male':'Female',rn=Number(m[2]),s=SOURCE_SHEETS.find(x=>x.gender===g),sh=s&&ss.getSheetByName(s.name);if(sh&&rn>=6&&rn<=sh.getLastRow()){const row=sh.getRange(rn,1,1,sh.getLastColumn()).getValues()[0],n=String(row[0]||'').trim();if(n&&VALID_YEARS.has(String(row[1]||'').trim())&&(!name||n.toLowerCase()===name.toLowerCase()))return{s,sh,row,rowNumber:rn}}}
  const hits=[];SOURCE_SHEETS.forEach(s=>{if(gender&&s.gender.toLowerCase()!==gender.toLowerCase())return;const sh=ss.getSheetByName(s.name);if(!sh)return;const v=sh.getDataRange().getValues();for(let r=5;r<v.length;r++)if(String(v[r][0]||'').trim().toLowerCase()===name.toLowerCase()&&VALID_YEARS.has(String(v[r][1]||'').trim()))hits.push({s,sh,row:v[r],rowNumber:r+1})});if(hits.length!==1)throw new Error(hits.length?'Athlete match is ambiguous.':'Athlete could not be located.');return hits[0]}
function display_(v){return v===null||v===undefined||v===''?'':typeof v==='number'?v:String(v).trim()}function same_(a,b){const na=Number(a),nb=Number(b);if(a!==''&&a!=null&&b!==''&&b!=null&&Number.isFinite(na)&&Number.isFinite(nb))return Math.abs(na-nb)<1e-9;return String(a==null?'':a).trim()===String(b==null?'':b).trim()}
function validate_(def,v){const n=Number(v);if(!Number.isFinite(n))throw new Error('Enter a numeric score.');if(def.timed?n<=1:n<=0.5)throw new Error('That score is outside the valid range.');return n}
function bestMetric_(row,def){let best=null;def.raws.forEach(i=>{const v=validPerf_(row[i],def.timed);if(v===null)return;const score=score_(row[i+1]);if(!best||(def.timed?v<best.value:v>best.value))best={value:v,score}});return best}
function validPerf_(v,timed){if(v===null||v===undefined||v==='')return null;if(typeof v==='string'&&/^(|DNP|DNF|-)$/i.test(v.trim()))return null;const n=Number(v);if(!Number.isFinite(n))return null;return timed?(n>1?n:null):(n>0.5?n:null)}function score_(v){if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null}
function coachContext_(ss,b){const t=metricTarget_(b),l=athleteLoc_(ss,b),cur=l.row[t.rawIndex];return{ok:true,athleteId:`${l.s.gender.toLowerCase()}-${l.rowNumber}`,athleteName:String(l.row[0]||'').trim(),gender:l.s.gender,metric:t.key,metricLabel:t.def.label,unit:t.def.unit,season:t.season,currentValue:cur===undefined?null:cur,currentDisplay:display_(cur),previousBest:bestMetric_(l.row,t.def)}}
// Keep calculated stars live even if a seasonal sheet cell contains an old fixed score.
function ensureScoreFormula_(l,t){
  const scoreCol=t.rawIndex+2, target=l.sh.getRange(l.rowNumber,scoreCol);
  if(target.getFormulaR1C1())return;
  // Prefer the identical metric/season column on the same gender's worksheet.
  const rows=l.sh.getLastRow()-5;
  if(rows>0){
    const formulas=l.sh.getRange(6,scoreCol,rows,1).getFormulasR1C1();
    const years=l.sh.getRange(6,2,rows,1).getValues();
    const ix=formulas.findIndex((r,i)=>VALID_YEARS.has(String(years[i][0]||'').trim())&&/^=IFERROR\(IFS\(/i.test(r[0]));
    if(ix>=0){target.setFormulaR1C1(formulas[ix][0]);return;}
  }
  // The same lift/test in another season uses equivalent relative references.
  for(const rawIndex of t.def.raws){
    if(rawIndex===t.rawIndex)continue;
    const formula=l.sh.getRange(l.rowNumber,rawIndex+2).getFormulaR1C1();
    if(/^=IFERROR\(IFS\(/i.test(formula)){target.setFormulaR1C1(formula);return;}
  }
  throw new Error('The spreadsheet star formula is missing and no verified template is available. Ask the athletic director to restore it before entering this score.');
}
function coachUpdate_(ss,b,c){const t=metricTarget_(b),l=athleteLoc_(ss,b),cur=l.row[t.rawIndex];if(Object.prototype.hasOwnProperty.call(b,'expectedCurrent')&&!same_(cur,b.expectedCurrent))return{ok:false,code:'SCORE_CHANGED',error:'That spreadsheet cell changed since you loaded it. Reload the current score before saving.'};const val=validate_(t.def,b.value);ensureScoreFormula_(l,t);l.sh.getRange(l.rowNumber,t.rawIndex+1).setValue(val);SpreadsheetApp.flush();const rec=l.sh.getRange(l.rowNumber,t.rawIndex+1,1,2).getValues()[0];logScore_(ss,c.email,l.s.gender,String(l.row[0]||'').trim(),t,cur,rec[0],'Coach Web App');CacheService.getScriptCache().remove(PUBLIC_CACHE_KEY);return{ok:true,athleteName:String(l.row[0]||'').trim(),metricLabel:t.def.label,unit:t.def.unit,season:t.season,oldValue:cur,newValue:rec[0],score:score_(rec[1])}}
function logScore_(ss,email,gender,name,t,oldV,newV,source){let sh=ss.getSheetByName(SCORE_LOG_SHEET);if(!sh){sh=ss.insertSheet(SCORE_LOG_SHEET);sh.getRange(1,1,1,9).setValues([['Timestamp','Coach Email','Athlete','Gender','Metric','Season','Old Value','New Value','Source']]);sh.setFrozenRows(1)}sh.appendRow([new Date(),email,name,gender,t.def.label,t.season,oldV,newV,source||'Coach Web App'])}

function getPendingSheet_(ss){let sh=ss.getSheetByName(PENDING_SCORE_SHEET);if(!sh){sh=ss.insertSheet(PENDING_SCORE_SHEET);sh.getRange(1,1,1,16).setValues([['Submission ID','Submitted At','Student Email','Athlete','Gender','Athlete ID','Metric Key','Metric','Season','Proposed Value','Status','Reviewed At','Reviewed By','Review Note','Applied Old Value','Applied New Value']]);sh.setFrozenRows(1)}return sh}

// Sport change requests share the score queue, but never write numeric score cells.
const SPORT_SEASONS={Fall:COL.fallSport,Winter:COL.winterSport,Spring:COL.springSport};
const SPORT_CHOICES={
 Male:{Fall:['🏈','🏃','🏊'],Winter:['🏀','⚽','🤼'],Spring:['⚾','👟','🎾','⛳','🎮']},
 Female:{Fall:['🏐','📣','🏃','🏊'],Winter:['🏀','⚽','🤼','💃','📣'],Spring:['🥎','👟','🎾','⛳']}
};
const NO_SPORT='__NONE__';
function sportRaw_(v){return String(v==null?'':v).trim()}
function sportLabel_(v){v=sportRaw_(v);if(!v||v===NO_SPORT)return 'No sport';if(v==='🏃‍♂️'||v==='🏃‍♀️')return 'Cross Country';return SPORT_MAP[v]||v}
function sportTarget_(gender,season,value){
  season=String(season||'');const col=SPORT_SEASONS[season],options=SPORT_CHOICES[gender]&&SPORT_CHOICES[gender][season];
  if(!Number.isInteger(col)||!options)throw new Error('Choose Fall, Winter, or Spring.');
  if(value!==undefined&&value!==NO_SPORT&&!options.includes(value))throw new Error('Choose an available sport for this season.');
  return {season,col,options,def:{label:'Sport Change'}};
}
function studentSportContext_(ss,a){
  const l=studentLoc_(ss,a);
  return {ok:true,seasons:Object.keys(SPORT_SEASONS).map(season=>{
    const t=sportTarget_(l.s.gender,season),current=sportRaw_(l.row[t.col]);
    return {season,currentValue:current,currentLabel:sportLabel_(current),options:t.options.map(v=>({value:v,label:sportLabel_(v)})).concat([{value:NO_SPORT,label:'No sport (remove)'}])};
  })};
}
function studentSubmitSport_(ss,a,b,c){
  const lock=LockService.getScriptLock();if(!lock.tryLock(5000))return{ok:false,code:'BUSY',error:'Submission queue is busy. Please try again.'};
  try{
    const l=studentLoc_(ss,a),value=sportRaw_(b.value),t=sportTarget_(l.s.gender,b.season,value),current=sportRaw_(l.row[t.col]);
    if(!Object.prototype.hasOwnProperty.call(b,'expectedCurrent')||sportRaw_(b.expectedCurrent)!==current)return{ok:false,code:'SPORT_CHANGED',error:'Your official sport changed. Reopen the request and try again.'};
    if((value===NO_SPORT?'':value)===current)return{ok:false,code:'NO_CHANGE',error:'This sport is already your official sport.'};
    const sh=getPendingSheet_(ss),v=sh.getDataRange().getValues();
    for(let r=1;r<v.length;r++){const x=v[r];if(String(x[10]||'').toLowerCase()==='pending'&&String(x[3]||'').trim().toLowerCase()===a.athlete.name.toLowerCase()&&String(x[4]||'').trim().toLowerCase()===a.athlete.gender.toLowerCase()&&String(x[6]||'')==='sport'&&String(x[8]||'')===t.season)return{ok:false,code:'DUPLICATE_PENDING',error:'A sport change is already pending for this season.'};}
    const id=Utilities.getUuid();
    // Column O holds the original sport while Pending, then the actual old value on approval.
    sh.appendRow([id,new Date(),c.email,a.athlete.name,a.athlete.gender,a.athlete.id,'sport','Sport Change',t.season,value,'Pending','','','',current||NO_SPORT,'']);
    return{ok:true,submissionId:id,status:'Pending'};
  }finally{lock.releaseLock()}
}
function reviewSport_(ss,sh,f,b,c,note){
  const r=f.row,t=sportTarget_(String(r[4]||''),String(r[8]||''),sportRaw_(r[9])),l=athleteLoc_(ss,{athleteId:String(r[5]||''),athleteName:String(r[3]||''),gender:String(r[4]||'')});
  const current=sportRaw_(l.row[t.col]),original=sportRaw_(r[14])===NO_SPORT?'':sportRaw_(r[14]),next=sportRaw_(r[9])===NO_SPORT?'':sportRaw_(r[9]);
  if(current!==original||!Object.prototype.hasOwnProperty.call(b,'expectedCurrent')||sportRaw_(b.expectedCurrent)!==current)return{ok:false,code:'SPORT_CHANGED',error:'The official sport changed since this request was submitted. Reject it with a note and ask the athlete to resubmit.'};
  const cell=l.sh.getRange(l.rowNumber,t.col+1);if(next)cell.setValue(next);else cell.clearContent();
  SpreadsheetApp.flush();const rec=sportRaw_(cell.getValue());
  sh.getRange(f.rowNumber,11,1,6).setValues([['Approved',new Date(),c.email,note,current||NO_SPORT,rec||NO_SPORT]]);
  logScore_(ss,c.email,l.s.gender,String(l.row[0]||'').trim(),t,current,rec,'Student Sport Request');
  CacheService.getScriptCache().remove(PUBLIC_CACHE_KEY);
  return{ok:true,submissionId:String(r[0]),status:'Approved',season:t.season,newValue:rec,newLabel:sportLabel_(rec)};
}

function studentLoc_(ss,a){return athleteLoc_(ss,{athleteId:a.athlete.id,athleteName:a.athlete.name,gender:a.athlete.gender})}
function studentContext_(ss,a,b){const t=metricTarget_(b),l=studentLoc_(ss,a),cur=l.row[t.rawIndex];return{ok:true,metric:t.key,metricLabel:t.def.label,unit:t.def.unit,season:t.season,currentValue:cur===undefined?null:cur,currentDisplay:display_(cur),previousBest:bestMetric_(l.row,t.def)}}
function studentSubmit_(ss,a,b,c){const t=metricTarget_(b),l=studentLoc_(ss,a),val=validate_(t.def,b.value),sh=getPendingSheet_(ss),lock=LockService.getScriptLock();if(!lock.tryLock(5000))return{ok:false,code:'BUSY',error:'Submission queue is busy. Please try again.'};try{const v=sh.getDataRange().getValues();for(let r=1;r<v.length;r++)if(String(v[r][PENDING_COL.status]||'').toLowerCase()==='pending'&&String(v[r][PENDING_COL.athleteId]||'')===a.athlete.id&&String(v[r][PENDING_COL.metricKey]||'')===t.key&&String(v[r][PENDING_COL.season]||'')===t.season)return{ok:false,code:'DUPLICATE_PENDING',error:'You already have a pending submission for this metric and season.'};const id=Utilities.getUuid();sh.appendRow([id,new Date(),c.email,a.athlete.name,a.athlete.gender,a.athlete.id,t.key,t.def.label,t.season,val,'Pending','','','','','']);return{ok:true,submissionId:id,status:'Pending'}}finally{lock.releaseLock()}}
function pendingPublic_(r){return{id:String(r[0]||''),submittedAt:dateIso_(r[1]),athleteName:String(r[3]||''),gender:String(r[4]||''),athleteId:String(r[5]||''),metric:String(r[6]||''),metricLabel:String(r[7]||''),season:String(r[8]||''),value:String(r[6]||'')==='sport'?sportRaw_(r[9]):Number(r[9]),valueLabel:String(r[6]||'')==='sport'?sportLabel_(r[9]):undefined,originalLabel:String(r[6]||'')==='sport'?sportLabel_(r[14]):undefined,status:String(r[10]||''),reviewedAt:dateIso_(r[11]),reviewedBy:String(r[12]||''),reviewNote:String(r[13]||'')}}
function mySubmissions_(ss,a,c,sportOnly=false){const sh=ss.getSheetByName(PENDING_SCORE_SHEET);if(!sh)return{ok:true,submissions:[]};const v=sh.getDataRange().getValues(),out=[];for(let r=v.length-1;r>=1&&out.length<10;r--)if(String(v[r][2]||'').trim().toLowerCase()===c.email&&(sportOnly?String(v[r][3]||'').trim().toLowerCase()===a.athlete.name.toLowerCase()&&String(v[r][4]||'').trim().toLowerCase()===a.athlete.gender.toLowerCase()&&String(v[r][6]||'')==='sport':String(v[r][5]||'')===a.athlete.id&&String(v[r][6]||'')!=='sport'))out.push(pendingPublic_(v[r]));return{ok:true,submissions:out}}
function pendingScores_(ss){const sh=ss.getSheetByName(PENDING_SCORE_SHEET);if(!sh)return{ok:true,count:0,submissions:[]};const v=sh.getDataRange().getValues(),out=[];for(let r=1;r<v.length;r++){if(String(v[r][10]||'').toLowerCase()!=='pending')continue;const x=pendingPublic_(v[r]);try{if(x.metric==='sport'){const t=sportTarget_(x.gender,x.season,x.value),l=athleteLoc_(ss,{athleteId:x.athleteId,athleteName:x.athleteName,gender:x.gender});x.currentValue=sportRaw_(l.row[t.col]);x.currentDisplay=sportLabel_(x.currentValue);x.stale=x.currentValue!==(sportRaw_(v[r][14])===NO_SPORT?'':sportRaw_(v[r][14]));}else{const t=metricTarget_({metric:x.metric,season:x.season}),l=athleteLoc_(ss,{athleteId:x.athleteId,athleteName:x.athleteName,gender:x.gender}),cur=l.row[t.rawIndex];x.currentValue=cur===undefined?null:cur;x.currentDisplay=display_(cur);x.unit=t.def.unit;x.previousBest=bestMetric_(l.row,t.def)}}catch(err){x.contextError=msg_(err)}out.push(x)}out.sort((a,b)=>a.athleteName.localeCompare(b.athleteName)||String(a.submittedAt).localeCompare(String(b.submittedAt)));return{ok:true,count:out.length,submissions:out}}
function findPending_(sh,id){const v=sh.getDataRange().getValues();for(let r=1;r<v.length;r++)if(String(v[r][0]||'')===id)return{rowNumber:r+1,row:v[r]};return null}
function reviewSubmission_(ss,b,c){const id=String(b.submissionId||'').trim(),decision=String(b.decision||'').trim().toLowerCase(),note=String(b.note||'').trim();if(!id)return{ok:false,code:'MISSING_ID',error:'Missing submission ID.'};if(!/^(approve|reject)$/.test(decision))return{ok:false,code:'INVALID_DECISION',error:'Decision must be approve or reject.'};const sh=getPendingSheet_(ss),lock=LockService.getScriptLock();if(!lock.tryLock(5000))return{ok:false,code:'BUSY',error:'Approval queue is busy. Please try again.'};try{const f=findPending_(sh,id);if(!f)return{ok:false,code:'NOT_FOUND',error:'Submission was not found.'};const r=f.row,status=String(r[10]||'').trim();if(status.toLowerCase()!=='pending')return{ok:false,code:'ALREADY_REVIEWED',error:`This submission is already ${status.toLowerCase()}.`};if(decision==='reject'){sh.getRange(f.rowNumber,11,1,4).setValues([['Rejected',new Date(),c.email,note]]);return{ok:true,submissionId:id,status:'Rejected'}}if(String(r[6]||'')==='sport')return reviewSport_(ss,sh,f,b,c,note);const t=metricTarget_({metric:String(r[6]||''),season:String(r[8]||'')}),l=athleteLoc_(ss,{athleteId:String(r[5]||''),athleteName:String(r[3]||''),gender:String(r[4]||'')}),cur=l.row[t.rawIndex];if(Object.prototype.hasOwnProperty.call(b,'expectedCurrent')&&!same_(cur,b.expectedCurrent))return{ok:false,code:'SCORE_CHANGED',error:'The official score changed since this approval list loaded. Refresh the approvals before approving.'};const val=validate_(t.def,r[9]);ensureScoreFormula_(l,t);l.sh.getRange(l.rowNumber,t.rawIndex+1).setValue(val);SpreadsheetApp.flush();const rec=l.sh.getRange(l.rowNumber,t.rawIndex+1,1,2).getValues()[0];sh.getRange(f.rowNumber,11,1,6).setValues([['Approved',new Date(),c.email,note,cur,rec[0]]]);logScore_(ss,c.email,l.s.gender,String(l.row[0]||'').trim(),t,cur,rec[0],'Student Submission');CacheService.getScriptCache().remove(PUBLIC_CACHE_KEY);return{ok:true,submissionId:id,status:'Approved',athleteName:String(l.row[0]||'').trim(),metricLabel:t.def.label,season:t.season,newValue:rec[0],score:score_(rec[1]),unit:t.def.unit}}finally{lock.releaseLock()}}
function dateIso_(v){if(!v)return null;const d=v instanceof Date?v:new Date(v);return isNaN(d.getTime())?String(v):d.toISOString()}

function primaryMap_(ss){const out={},sh=ss.getSheetByName(ACCOUNTS_SHEET);if(!sh)return out;const v=sh.getDataRange().getValues();for(let r=1;r<v.length;r++){if(/^(disabled|inactive|blocked)$/i.test(String(v[r][6]||'Active').trim()))continue;const name=String(v[r][2]||'').trim(),g=String(v[r][3]||'').trim(),p=String(v[r][4]||'').trim();if(name&&g&&p)out[g.toLowerCase()+'|'+name.toLowerCase()]=p}return out}
// Eligibility is decided here. Never include the measurement in the public payload.
function strengthRating_(row,lifts){
  const weight=row[COL.bodyweight];
  const rating=Number.isFinite(weight)&&weight>0?score_(row[COL.strength]):null;
  if(rating===null)Object.values(lifts).forEach(lift=>{lift.score=null});
  return rating;
}
function buildPublicPayload_(){const cache=CacheService.getScriptCache(),cached=cache.get(PUBLIC_CACHE_KEY);if(cached)return JSON.parse(cached);const ss=getSpreadsheet_(),pm=primaryMap_(ss),athletes=[];SOURCE_SHEETS.forEach(s=>{const sh=ss.getSheetByName(s.name);if(!sh)throw new Error('Missing sheet: '+s.name);const v=sh.getDataRange().getValues();for(let r=5;r<v.length;r++){const row=v[r],name=String(row[0]||'').trim(),year=String(row[1]||'').trim();if(!name||!VALID_YEARS.has(year))continue;const tests={},lifts={};['med','vert','broad','pro','dash'].forEach(k=>{const x=bestMetric_(row,METRICS[k]);if(x)tests[k]=x});['bench','squat','dead','clean'].forEach(k=>{const x=bestMetric_(row,METRICS[k]);if(x)lifts[k]=x});const sports=sports_(row),strength=strengthRating_(row,lifts),overall=strength===null?null:score_(row[8]),academics=score_(row[9]),athleticism=score_(row[61]);let club=validPerf_(row[162],false);if(club===null){const vals=Object.values(lifts).map(x=>x.value).filter(Number.isFinite).sort((a,b)=>b-a);if(vals.length>=3)club=vals.slice(0,3).reduce((a,b)=>a+b,0)}const bonus=sportBonus_(sports,overall,academics,athleticism,strength),saved=String(pm[s.gender.toLowerCase()+'|'+name.toLowerCase()]||'').trim(),primary=saved&&sports.includes(saved)?saved:null;athletes.push({id:`${s.gender.toLowerCase()}-${r+1}`,name,year,gender:s.gender,overall,academics,gpaRange:gpaRange_(row[10]),athleticism,strength,club1000:club,sports,primarySportIcon:primary,primarySport:primary?sportName_(primary):null,sportBonus:bonus.value,sportBonusSource:bonus.source,tests,lifts})}});const p={ok:true,version:'v10-student-submissions',schemaVersion:7,generatedAt:new Date().toISOString(),source:'Athlete Training 2026-27',athleteCount:athletes.length,athletes},text=JSON.stringify(p);if(text.length<95000)cache.put(PUBLIC_CACHE_KEY,text,CACHE_SECONDS);return p}
function sportName_(i){i=String(i||'').trim();return SPORT_MAP[i]||i}function sportBonus_(s,o,a,ath,str){if(s.length)return{value:Math.min(s.length,3)*.1,source:'sports'};const c=[a,ath,str];if(o!==null&&c.every(v=>v!==null)){const avg=c.reduce((x,y)=>x+y,0)/3,n=Math.round((o-avg)*10)/10;if(n>=0&&n<=.3)return{value:n,source:'inferred'}}return{value:null,source:'unknown'}}function gpaRange_(v){const n=Number(v);if(v===null||v===undefined||v===''||!Number.isFinite(n))return null;if(n>=3.5)return'3.5–4.0';if(n>=3)return'3.0–3.4';if(n>=2.5)return'2.5–2.9';if(n>=2)return'2.0–2.4';return'<2.0'}function json_(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)}

