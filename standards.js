// The reference guide is static. Nothing selected in it is sent to the score service.
(function(){
  'use strict';
  const tests=[
    ['Med ball toss','ft'],['Vertical jump','in'],['Broad jump','in'],
    ['Pro agility','sec',true],['40-yard dash','sec',true]
  ];
  const lifts=['Bench press','Back squat','Deadlift','Clean'].map(name=>[name,'lb']);
  const modal=document.createElement('dialog');
  modal.id='standards';modal.setAttribute('aria-labelledby','stdTitle');
  modal.innerHTML=`
    <header>
      <div class="stdTop"><div><div class="stdYear">GLOBE ATHLETICS &nbsp; / &nbsp; 2026–27</div>
        <h2 id="stdTitle">Scoring standards</h2></div>
        <button type="button" class="stdClose" aria-label="Close standards" autofocus>×</button>
      </div>
      <div class="stdSwitch" role="group" aria-label="Standards by gender">
        <button type="button" data-group="Male">Male</button>
        <button type="button" data-group="Female">Female</button>
      </div>
    </header>
    <div class="stdBody">
      <p class="stdGuide">Find the highest star rating you reach. Meet or beat the number in that column.</p>
      <section class="stdTests">
        <div class="stdHeading"><h3>Athleticism</h3>
          <div class="stdSwitch" role="group" aria-label="Age group">
            <button type="button" data-age="0">Ages 14–16</button>
            <button type="button" data-age="1">17–19</button>
          </div>
        </div>
        <p>Higher is better for throws and jumps. Lower is better for times.</p>
        <div id="stdTests"></div>
      </section>
      <section class="stdLifts">
        <div class="stdHeading"><h3>Strength</h3>
          <label>Bodyweight <select id="stdWeight"></select></label>
        </div>
        <p>Choose a weight class to see the minimum lift for each rating. Strength and overall scores stay blank until bodyweight is recorded.</p>
        <div id="stdLifts"></div>
      </section>
      <section class="stdGrades">
        <div class="stdHeading"><h3>Academics</h3></div>
        <div id="stdGrades"></div>
        <p>A GPA of zero earns zero stars.</p>
      </section>
      <p class="stdFoot">The overall score averages academics, athleticism and strength, then adds 0.1 per sport season, up to 0.3.</p>
    </div>`;
  document.body.appendChild(modal);
  const get=q=>modal.querySelector(q);
  const weight=get('#stdWeight');
  let group='Male',age=0;
  function table(target,caption,labels,values){
    const head=[1,2,3,4,5].map(i=>`<th scope="col" aria-label="${i} star${i===1?'':'s'}">${i}<span>★</span></th>`).join('');
    const rows=labels.map(([name,unit,timed],i)=>{
      const fmt=n=>timed?n.toFixed(2):String(n);
      const cuts=values[i].map(fmt);
      const cells=[(timed?'&gt;':'&lt;')+cuts[0],...cuts];
      return `<tr><th scope="row">${name} <small>${unit}</small></th>${cells.map(n=>`<td>${n}</td>`).join('')}</tr>`;
    }).join('');
    get(target).innerHTML=`<table aria-label="${caption}"><thead><tr><th scope="col">${target==='#stdTests'?'Test':target==='#stdLifts'?'Lift':'Measure'}</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
  }
  function showTests(){
    modal.querySelectorAll('[data-age]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.age===age)));
    table('#stdTests',group+' athletic tests, ages '+(age?'17–19':'14–16'),tests,trainingStandards[group].ages[age]);
  }
  function showLifts(){
    table('#stdLifts',group+' strength, '+weight.selectedOptions[0].text,lifts,trainingStandards[group].lifts[weight.selectedIndex]);
  }
  function showGroup(g){
    group=g==='Female'?'Female':'Male';
    modal.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group===group)));
    const limits=trainingStandards[group].bands;
    weight.replaceChildren(...[0,...limits].map((n,i)=>{
      const label=i===0?'Under '+limits[0]:i===limits.length?n+'+':n+'–'+(limits[i]-1);
      return new Option(label+' lb',String(i));
    }));
    showTests();showLifts();
  }
  table('#stdGrades','GPA standards',[['GPA','']],[[2,2.5,3,3.5]]);
  modal.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>showGroup(b.dataset.group));
  modal.querySelectorAll('[data-age]').forEach(b=>b.onclick=()=>{age=+b.dataset.age;showTests()});
  weight.onchange=showLifts;
  get('.stdClose').onclick=()=>modal.close();
  modal.addEventListener('close',()=>{
    if(location.hash==='#standards')history.replaceState(null,'',location.pathname+location.search);
  });
  function open(){
    const id=new URLSearchParams(location.hash.slice(1)).get('athlete');
    const athlete=id&&AthleteRoster.byId(DATA.athletes,id);
    age=0;showGroup(athlete?.gender||document.querySelector('input[name=gender]:checked')?.value);
    modal.showModal();modal.scrollTop=0;
  }
  document.querySelectorAll('[data-standards]').forEach(b=>{b.setAttribute('aria-haspopup','dialog');b.onclick=open});
  if(location.hash==='#standards')open();
  window.addEventListener('hashchange',()=>{if(location.hash==='#standards'&&!modal.open)open()});
})();
