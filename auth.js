// Student Google sign-in for preview and permanent site.
(function(){
  const page=(location.pathname.split('/').pop()||'index.html').toLowerCase();
  if (!['index.html','v10-preview.html'].includes(page)) return;

  const LEGACY_KEY = 'globe-athlete-id-token';
  const SESSION_KEY = 'globe-athlete-app-session-v1';
  const AUTH_FAILURES = new Set(['AUTH_REQUIRED','SESSION_EXPIRED','GOOGLE_TOKEN_INVALID','DISTRICT_ACCOUNT_REQUIRED','ACCOUNT_NOT_LINKED','ACCOUNT_DISABLED','ACCOUNT_MISMATCH','ATHLETE_NOT_FOUND']);
  const DEFAULT_DOMAIN = 'globeschools.org';
  let appToken = '';
  let expiresAt = 0;
  let remembered = false;
  let lastValidated = 0;
  let restoring = false;
  let expiryTimer = null;
  let rememberChoice = null;
  let sessionGeneration = 0;
  let session = null;
  let authUi = null;
  let messageEl = null;
  let signInSlot = null;

  function endpoint(){ return String(window.ATHLETE_DATA_URL || '').trim(); }
  function clientId(){ return String(window.GOOGLE_CLIENT_ID || '').trim(); }
  function domain(){ return String(window.AUTH_ALLOWED_DOMAIN || DEFAULT_DOMAIN).trim(); }

  function injectStyles(){
    const style = document.createElement('style');
    style.textContent = `
      .brand{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
      .authUi{display:flex;align-items:center;gap:8px;margin-left:auto;letter-spacing:normal;flex-wrap:wrap}
      .authPill,.authAction{border:1px solid #3b3b3b;border-radius:999px;background:#151515;color:#eee;padding:8px 11px;font:700 12px/1.1 Inter,Arial,sans-serif}
      .authAction{cursor:pointer}.authAction:hover{border-color:#666}.authAction.primary{border-color:#6c451d;background:#24180d;color:#f2a34a}
      .authMessage{font:600 11px/1.35 Inter,Arial,sans-serif;color:#aaa;max-width:320px;text-align:right}
      .authMessage.error{color:#ff8f8f}.authMessage.good{color:#8cf0aa}
      #googleSignInSlot{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
      .rememberDevice{display:flex;gap:6px;align-items:center;color:#bbb;font:600 11px/1.3 Inter,Arial,sans-serif;cursor:pointer}
      .rememberDevice input{accent-color:#f58220;min-width:16px;min-height:16px;cursor:pointer}
      @media(max-width:650px){.brand{align-items:flex-start}.authUi{width:100%;margin-left:0;justify-content:flex-start}.authMessage{text-align:left;max-width:none;width:100%}}
    `;
    document.head.appendChild(style);
  }

  function buildAuthUi(){
    const brand = document.querySelector('.brand');
    if (!brand) return false;
    authUi = document.createElement('div');
    authUi.className = 'authUi';
    signInSlot = document.createElement('div');
    signInSlot.id = 'googleSignInSlot';
    messageEl = document.createElement('div');
    messageEl.className = 'authMessage';
    authUi.append(signInSlot, messageEl);
    brand.appendChild(authUi);
    return true;
  }

  function setMessage(text, mode){
    if (!messageEl) return;
    messageEl.textContent = text || '';
    messageEl.className = 'authMessage' + (mode ? ' ' + mode : '');
  }

  // Keep the opaque app token out of the public session object and never store Google ID tokens.
  function storage(kind){try{return window[kind]}catch(_){return null}}
  function getStored(kind,key){try{return storage(kind)?.getItem(key)||''}catch(_){return ''}}
  function removeStored(kind,key){try{storage(kind)?.removeItem(key)}catch(_){}}
  function persistToken(newLogin){
    const data=JSON.stringify({token:appToken,expiresAt}),kind=remembered?'localStorage':'sessionStorage';
    try{
      const target=storage(kind);
      if(!target)throw new Error('Storage unavailable');
      // Do not delete/re-add an unchanged token during a restore; other tabs share localStorage.
      if(target.getItem(SESSION_KEY)!==data)target.setItem(SESSION_KEY,data);
      if(newLogin)removeStored(remembered?'sessionStorage':'localStorage',SESSION_KEY);
    }catch(_){
      remembered=false;
      try{storage('sessionStorage')?.setItem(SESSION_KEY,data)}catch(__){}
    }
  }
  function savedToken(){
    for(const kind of ['sessionStorage','localStorage']){
      let item=null;try{item=JSON.parse(getStored(kind,SESSION_KEY)||'null')}catch(_){}
      if(item&&/^[a-f0-9]{64}$/.test(item.token||'')&&Number(item.expiresAt)>Date.now())
        return{...item,remembered:kind==='localStorage'};
      if(item)removeStored(kind,SESSION_KEY);
    }
    return null;
  }
  function clearCredentials(){
    for(const kind of ['sessionStorage','localStorage']){
      // Do not remove a different account's newer session from another tab.
      let item=null;try{item=JSON.parse(getStored(kind,SESSION_KEY)||'null')}catch(_){}
      if(!appToken||!item||item.token===appToken)removeStored(kind,SESSION_KEY);
    }
    removeStored('sessionStorage',LEGACY_KEY);
    appToken='';expiresAt=0;remembered=false;session=null;lastValidated=0;
    if(expiryTimer)clearTimeout(expiryTimer);expiryTimer=null;
    sessionGeneration++;
  }
  function authMessage(result){
    if(result?.code==='ACCOUNT_NOT_LINKED')return 'Your school Google login worked, but athletics needs to link your email. Contact your coach or athletic director.';
    if(result?.code==='DISTRICT_ACCOUNT_REQUIRED')return 'Choose your @'+domain()+' school Google account, not a personal account.';
    return result?.error||'Sign-in expired. Please sign in again.';
  }
  function expireSession(result){
    clearCredentials();publishSession();renderGoogleButton();setMessage(authMessage(result),'error');
  }
  async function request(action,auth,extra){
    const url=endpoint();
    if(!url)throw new Error('Live data endpoint is not configured.');
    const body=Object.assign({},extra||{},{action},auth||{});
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
    try{
      const response=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body),cache:'no-store',signal:controller.signal});
      if(!response.ok)throw new Error('Login service returned HTTP '+response.status+'. Please try again.');
      return await response.json();
    }finally{clearTimeout(timer)}
  }
  async function post(action,extra){
    const token=appToken;
    if(!token||Date.now()>=expiresAt){
      const result={ok:false,code:'SESSION_EXPIRED',error:'Your sign-in expired. Please sign in again.'};
      if(session)expireSession(result);
      return result;
    }
    const result=await request(action,{appSession:token},extra);
    // Never replay a write automatically; only expire the matching local session on a definitive auth failure.
    if(!result.ok&&AUTH_FAILURES.has(result.code)&&appToken===token)expireSession(result);
    return result;
  }
  window.globeAuthPost=post;

  function publishSession(){
    window.globeCurrentSession = session;
    window.dispatchEvent(new CustomEvent('globe-auth-session', { detail: session }));
  }

  function renderSignedIn(){
    if (!authUi || !session) return;
    signInSlot.innerHTML = '';
    const athlete = session.athlete;
    const who = document.createElement('span');
    who.className = 'authPill';
    who.textContent = athlete ? athlete.name : (session.email || 'Signed in');
    signInSlot.appendChild(who);
    if (athlete) {
      const myProfile = document.createElement('button');
      myProfile.type = 'button';
      myProfile.className = 'authAction primary';
      myProfile.textContent = 'My Profile';
      myProfile.addEventListener('click', () => {
        if (typeof window.openProfile === 'function') window.openProfile(athlete.id);
      });
      signInSlot.appendChild(myProfile);
    }
    const out = document.createElement('button');
    out.type = 'button';
    out.className = 'authAction';
    out.textContent = 'Sign Out';
    out.addEventListener('click', signOut);
    signInSlot.appendChild(out);
    setMessage(remembered ? 'Signed in on this device for up to 7 days.' : athlete ? 'District account linked. Sign out on shared devices.' : 'Signed in. Sign out on shared devices.', 'good');
    publishSession();
  }

  function scheduleExpiry(){
    if(expiryTimer)clearTimeout(expiryTimer);
    if(!appToken||!expiresAt)return;
    expiryTimer=setTimeout(()=>{
      if(session&&Date.now()>=expiresAt)expireSession({error:'Your sign-in expired. Please sign in again.'});
      else scheduleExpiry();
    },Math.max(1,expiresAt-Date.now()));
  }
  function acceptSession(result,token,open){
    appToken=token;expiresAt=Number(result.sessionExpiresAt)||0;remembered=result.remember===true;
    if(!/^[a-f0-9]{64}$/.test(appToken)||expiresAt<=Date.now())throw new Error('The login service did not return a valid app session. Please try again.');
    // Deliberately omit the credential from globeCurrentSession, used by the score-entry UI.
    const {appSession:unused,...publicSession}=result;
    session=publicSession;lastValidated=Date.now();persistToken(open);removeStored('sessionStorage',LEGACY_KEY);
    scheduleExpiry();renderSignedIn();
    if(open&&session.athlete&&typeof window.openProfile==='function')window.openProfile(session.athlete.id);
  }
  async function signOut(){
    const token=appToken;
    clearCredentials();
    if(window.google&&google.accounts&&google.accounts.id)google.accounts.id.disableAutoSelect();
    publishSession();renderGoogleButton();setMessage('Signed out.');
    if(token){
      try{await request('logout',{appSession:token});}
      catch(_){if(!session)setMessage('Signed out on this device. The login service could not be reached to revoke the session.','error');}
    }
  }
  async function useCredential(credential){
    const googleToken=String(credential||'').trim();
    if(!googleToken||restoring)return;
    const remember=!!rememberChoice?.checked;
    const generation=++sessionGeneration;
    restoring=true;setMessage('Checking district account…');
    try{
      const result=await request('session',{idToken:googleToken},{remember});
      if(generation!==sessionGeneration)return;
      if(!result.ok){expireSession(result);return;}
      acceptSession(result,result.appSession,true);
    }catch(err){
      if(generation!==sessionGeneration)return;
      // Leave no saved Google token behind. Report temporary network errors accurately.
      clearCredentials();publishSession();renderGoogleButton();setMessage(err?.message||'Sign-in could not be completed. Try again.','error');
    }finally{restoring=false;}
  }

  function renderGoogleButton(){
    if (!signInSlot) return;
    signInSlot.innerHTML = '';
    const cid = clientId();
    if (!cid) {
      const disabled = document.createElement('span');
      disabled.className = 'authPill';
      disabled.textContent = 'Student Login · setup needed';
      signInSlot.appendChild(disabled);
      setMessage('Google Client ID still needs to be connected.');
      return;
    }
    if (!window.google || !google.accounts || !google.accounts.id) { setMessage('Loading Google sign-in…'); return; }
    google.accounts.id.initialize({
      client_id: cid,
      callback: response => useCredential(response && response.credential),
      hd: domain(),
      auto_select: false,
      cancel_on_tap_outside: true
    });
    const googleHost=document.createElement('div');signInSlot.appendChild(googleHost);
    google.accounts.id.renderButton(googleHost, {
      type: 'standard', theme: 'filled_black', size: 'medium', text: 'signin_with', shape: 'pill', logo_alignment: 'left'
    });
    const label=document.createElement('label');label.className='rememberDevice';
    rememberChoice=document.createElement('input');rememberChoice.type='checkbox';
    label.append(rememberChoice,document.createTextNode('Keep me signed in for 7 days (private device only)'));signInSlot.appendChild(label);
    setMessage(`Students must use @${domain()}.`);
  }

  function loadGoogleIdentity(){
    // Restoring an app session does not depend on Google's short-lived credential or identity UI.
    restoreSession();
    if(window.google&&google.accounts&&google.accounts.id){if(!session&&!restoring)renderGoogleButton();return;}
    const existing=document.querySelector('script[data-globe-gsi]');if(existing)return;
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';script.async=true;script.defer=true;script.dataset.globeGsi='1';
    script.onload=()=>{if(!session&&!restoring){const prior=messageEl?.className.includes('error')?messageEl.textContent:'';if(prior&&savedToken())showRestoreRetry(prior.replace(' Your saved session has not been erased.',''));else{renderGoogleButton();if(prior)setMessage(prior,'error');}}};
    script.onerror=()=>{if(!session&&!restoring)setMessage('Google sign-in could not load. Refresh to try again.','error');};
    document.head.appendChild(script);
  }

  function showRestoreRetry(message){
    renderGoogleButton();
    const retry=document.createElement('button');retry.type='button';retry.className='authAction primary';retry.textContent='Retry sign-in';
    retry.addEventListener('click',()=>restoreSession(true));signInSlot.appendChild(retry);
    setMessage(message+' Your saved session has not been erased.','error');
  }
  async function restoreSession(force=false){
    if(restoring||!endpoint())return;
    if(session&&!force)return;
    const saved=appToken?{token:appToken,expiresAt,remembered}:savedToken();
    const legacy=saved?'':getStored('sessionStorage',LEGACY_KEY);
    if(!saved&&!legacy)return;
    if(saved&&Number(saved.expiresAt)<=Date.now()){expireSession({error:'Your sign-in expired. Please sign in again.'});return;}
    const generation=sessionGeneration;
    restoring=true;setMessage('Restoring sign-in…');
    try{
      const result=await request('session',saved?{appSession:saved.token}:{idToken:legacy},{remember:false});
      if(generation!==sessionGeneration)return;
      if(!result.ok){
        if(AUTH_FAILURES.has(result.code)){expireSession(result);return;}
        throw new Error(result.error||'Login service temporarily unavailable.');
      }
      acceptSession(result,saved?saved.token:result.appSession,false);
    }catch(err){
      if(generation!==sessionGeneration)return;
      if(session){setMessage('Connection temporarily unavailable. Your sign-in is saved.','error');}
      else showRestoreRetry(err?.message||'Could not restore sign-in.');
    }finally{restoring=false;}
  }
  function resumeSession(){
    if(session&&Date.now()>=expiresAt){expireSession({error:'Your sign-in expired. Please sign in again.'});return;}
    if(!session||Date.now()-lastValidated>15*60*1000)restoreSession(true);
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)resumeSession()});
  window.addEventListener('storage',e=>{
    if(e.key!==SESSION_KEY||!remembered||!session)return;
    const saved=savedToken();
    if(!saved||saved.token!==appToken){
      // Another tab removed or replaced the remembered token: clear this tab without erasing the new login.
      appToken='';expiresAt=0;remembered=false;session=null;lastValidated=0;sessionGeneration++;
      if(expiryTimer)clearTimeout(expiryTimer);expiryTimer=null;
      publishSession();renderGoogleButton();setMessage('Sign-in changed in another tab. Please sign in again.');
    }
  });

  function waitForConfig(tries){
    if (typeof window.GOOGLE_CLIENT_ID !== 'undefined' && endpoint()) { loadGoogleIdentity(); return; }
    if (tries <= 0) { loadGoogleIdentity(); return; }
    setTimeout(() => waitForConfig(tries - 1), 100);
  }

  function start(){ injectStyles(); if (!buildAuthUi()) return; waitForConfig(40); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true}); else start();
})();
