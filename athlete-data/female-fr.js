window.ATHLETE_CHUNKS=window.ATHLETE_CHUNKS||[];window.ATHLETE_CHUNKS.push(...[["female-132","Stella Graham","Fr","Female",2.5,5,1,1.5,"3.5–4.0",210,0,[],4.9,1,9.5,1,44,1,7.6,1,8.73,1,40,1,65,2,105,2,35,1]]);

// Load live Sheet sync, login, coach entry, student submissions, coach approvals, and external profile links.
window.addEventListener('DOMContentLoaded',()=>{
  const live=document.createElement('script');
  live.src='live-data.js?v=8';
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

