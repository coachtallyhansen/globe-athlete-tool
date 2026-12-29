window.ATHLETE_CHUNKS=window.ATHLETE_CHUNKS||[];window.ATHLETE_CHUNKS.push(...[["female-132","Stella Graham","Fr","Female",2.5,5.0,1.0,1.5,"3.5–4.0",210,0,[],4.9,1.0,9.5,1.0,44.0,1.0,7.6,1.0,8.73,1.0,40.0,1.0,65.0,2.0,105.0,2.0,35.0,1.0]]);

// Load live Sheet sync, login, coach entry, student submissions, coach approvals, and external profile links.
window.addEventListener('DOMContentLoaded',()=>{
  const live=document.createElement('script');
  live.src='live-data.js?v=7';
  live.async=true;
  live.onload=()=>{
    const debug=document.createElement('script');
    debug.src='auth-debug.js?v=2';
    debug.async=true;
    debug.onload=()=>{
      const auth=document.createElement('script');
      auth.src='auth.js?v=6';
      auth.async=true;
      auth.onload=()=>{
        [
          ['coach-entry.js?v=5'],
          ['student-submit.js?v=2'],
          ['coach-approvals.js?v=2'],
          ['maxpreps-links.js?v=5'],
          ['profile-review.js?v=2']
        ].forEach(([src])=>{const s=document.createElement('script');s.src=src;s.async=true;document.head.appendChild(s)});
      };
      document.head.appendChild(auth);
    };
    document.head.appendChild(debug);
  };
  document.head.appendChild(live);
});

