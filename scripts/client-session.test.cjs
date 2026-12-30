const assert=require('node:assert/strict'),vm=require('node:vm'),{readFileSync}=require('node:fs');
const code=readFileSync(process.argv[2]||'auth.js','utf8'),KEY='globe-athlete-app-session-v1',LEGACY='globe-athlete-id-token';
const store=()=>{let m=new Map;return{getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
class E{constructor(tag){this.tag=tag;this.children=[];this.className='';this.textContent='';this.listeners={};this.dataset={};this.checked=false;}append(...v){this.children.push(...v)}appendChild(v){this.children.push(v);return v;}set innerHTML(v){this.children=[];}addEventListener(k,fn){this.listeners[k]=fn}}
const find=(e,f)=>f(e)?e:e.children?.map(c=>typeof c==='object'&&find(c,f)).find(Boolean);
const local=store(),shared=store(),calls=[],token='a'.repeat(64),expiry=Date.now()+7*86400000;let networkFail=false,revoked=false,deny=null;
function build(sessionStorage,localStorage){
 const brand=new E('div'),head=new E('head'),document={readyState:'complete',head,createElement:t=>new E(t),createTextNode:t=>t,querySelector:s=>s==='.brand'?brand:null,addEventListener(){},hidden:false};
 let callback;const google={accounts:{id:{initialize:x=>callback=x.callback,renderButton:(host)=>{host.append(new E('google-button'))},disableAutoSelect(){}}}};
 const window={ATHLETE_DATA_URL:'https://example.test',GOOGLE_CLIENT_ID:'test-client',AUTH_ALLOWED_DOMAIN:'globeschools.org',sessionStorage,localStorage,google,dispatchEvent(){},addEventListener(){},openProfile:id=>{window.opened=id}};
 const ctx=vm.createContext({window,document,google,location:{pathname:'/index.html'},AbortController,CustomEvent:class{constructor(n,d){this.detail=d.detail}},setTimeout:()=>1,clearTimeout(){},fetch:async(u,opt)=>{let b=JSON.parse(opt.body);calls.push(b);if(networkFail)throw Error('Temporary network issue');let r;
 if(deny&&b.action==='session'){r={ok:false,code:deny,error:'School sign-in was rejected.'};deny=null;}
 else if(b.action==='logout'){revoked=true;r={ok:true}}
 else if(b.action==='session'){r=b.appSession&&revoked?{ok:false,code:'SESSION_EXPIRED',error:'Expired'}:{ok:true,role:'Student',athlete:{id:'female-6',name:'Student One'},sessionExpiresAt:b.idToken&&!b.remember?Date.now()+12*3600000:expiry,remember:b.idToken?!!b.remember:true,...(b.idToken?{appSession:token}:{})}}
 else r={ok:true};
 return{ok:true,json:async()=>r};}});
 vm.runInContext(code,ctx);return {window,brand,login:async credential=>callback({credential}),check:()=>find(brand,e=>e.tag==='input'),button:t=>find(brand,e=>e.tag==='button'&&e.textContent===t),message:()=>find(brand,e=>String(e.className).startsWith('authMessage'))};
}
(async()=>{
 let b=build(shared,local);assert(b.check());b.check().checked=true;await b.login('temporary-google-id');assert.equal(b.window.globeCurrentSession.athlete.name,'Student One');assert.equal(b.window.globeCurrentSession.appSession,undefined);assert.equal(b.window.opened,'female-6');assert.equal(JSON.parse(local.getItem(KEY)).token,token);assert.equal(shared.getItem(LEGACY),null);
 const newTab=build(store(),local);await new Promise(r=>setImmediate(r));assert.equal(newTab.window.globeCurrentSession.athlete.id,'female-6');assert.equal(calls.at(-1).appSession,token);assert.equal(calls.at(-1).idToken,undefined);
 networkFail=true;try{await newTab.window.globeAuthPost('studentMySubmissions')}catch(_){}assert(newTab.window.globeCurrentSession);assert(local.getItem(KEY));networkFail=false;
 await newTab.window.globeAuthPost('studentMySubmissions');assert.equal(calls.at(-1).appSession,token);
 await newTab.button('Sign Out').listeners.click();assert.equal(local.getItem(KEY),null);assert.equal(revoked,true);assert.equal(newTab.window.globeCurrentSession,null);
 revoked=false;const normalLocal=store(),normalTab=store(),normal=build(normalTab,normalLocal);await normal.login('short-token');assert(normalTab.getItem(KEY));assert.equal(normalLocal.getItem(KEY),null);assert.equal(normal.window.globeCurrentSession.remember,false);
 const b2=build(store(),store());deny='ACCOUNT_NOT_LINKED';await b2.login('google-id');assert.match(b2.message().textContent,/athletics needs to link/);
 console.log('PASS: remember opt-in, token-only storage, reopen restore, temporary failure preserved, authorized API request, sign-out, shared-device tab-only storage, helpful error.');
})().catch(e=>{console.error(e);process.exitCode=1});