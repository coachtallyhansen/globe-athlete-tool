// The example is local to this dialog. It never reads or updates athlete scores.
(function(){
  'use strict';
  const tests=[
    ['Med ball toss','ft'],['Vertical jump','in'],['Broad jump','in'],
    ['Pro agility','sec',true],['40-yard dash','sec',true]
  ];
  const lifts=['Bench press','Back squat','Deadlift','Clean'].map(name=>[name,'lb']);
  const exampleScores=[5,4,3];
  const average=exampleScores.reduce((sum,n)=>sum+n,0)/exampleScores.length;
  const scores=exampleScores.map(n=>n.toFixed(1));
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
      <section class="stdGrades">
        <h3>Academics</h3>
        <p>Your GPA determines your star rating. A GPA of zero earns zero stars.</p>
        <div id="stdGrades"></div>
      </section>
      <section class="stdTests">
        <h3>Athleticism</h3>
        <p>Average your best star rating for each of the five tests. Higher is better for throws and jumps. Lower is better for times.</p>
        <div id="stdTests"></div>
      </section>
      <section class="stdLifts">
        <div class="stdHeading"><h3>Strength</h3>
          <label>Bodyweight <select id="stdWeight"></select></label>
        </div>
        <p>Choose your weight class, then average your best star rating for each of the four lifts. Strength and overall scores stay blank until bodyweight is recorded.</p>
        <div id="stdLifts"></div>
      </section>
      <section class="stdFormula">
        <h3>How your overall score works</h3>
        <p>Add your three scores and divide by three. Each category counts equally. Then add your sport bonus.</p>
        <p class="stdEquation">(Academics + Athleticism + Strength) ÷ 3<br>+ Sport bonus = Overall score</p>
        <p><strong>Sport bonus</strong> &nbsp;Earn <b>+0.1</b> for each season you play a sport. Two sports in the same season count once. Playing in all three seasons earns the maximum <b>+0.3</b>.</p>
      </section>
      <section class="stdExample">
        <h3>Example athlete · Alex</h3>
        <dl>
          <div class="stdGrades"><dt>Academics</dt><dd>${scores[0]}</dd></div>
          <div class="stdTests"><dt>Athleticism</dt><dd>${scores[1]}</dd></div>
          <div class="stdLifts"><dt>Strength</dt><dd>${scores[2]}</dd></div>
        </dl>
        <p class="stdAverage">Average &nbsp; (${scores.join(' + ')}) ÷ 3 = <b>${average.toFixed(1)}</b></p>
        <p>Change Alex’s seasons to see the sport bonus.</p>
        <div class="stdSeasons" role="group" aria-label="Alex’s seasons">
          <label><input type="checkbox" checked>Fall</label>
          <label><input type="checkbox" checked>Winter</label>
          <label><input type="checkbox">Spring</label>
        </div>
        <output aria-live="polite" aria-atomic="true"></output>
      </section>
    </div>`;
  document.body.appendChild(modal);
  const get=q=>modal.querySelector(q);
  const seasons=get('.stdSeasons');
  function showExample(){
    const bonus=seasons.querySelectorAll('input:checked').length/10;
    get('.stdExample output').innerHTML=`
      <span>Sport bonus <b>+${bonus.toFixed(1)}</b></span>
      <span>Overall score <b>${average.toFixed(1)} + ${bonus.toFixed(1)} = <strong>${(average+bonus).toFixed(1)}</strong></b></span>`;
  }
  seasons.onchange=showExample;
  const weight=get('#stdWeight');
  let group='Male';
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
    table('#stdTests',group+' athletic tests',tests,trainingStandards[group].tests);
    showLifts();
  }
  table('#stdGrades','GPA standards',[['GPA','']],[[2,2.5,3,3.5]]);
  modal.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>showGroup(b.dataset.group));
  weight.onchange=showLifts;
  get('.stdClose').onclick=()=>modal.close();
  modal.addEventListener('close',()=>{
    if(location.hash==='#standards')history.replaceState(null,'',location.pathname+location.search);
  });
  function open(){
    const id=new URLSearchParams(location.hash.slice(1)).get('athlete');
    const athlete=id&&AthleteRoster.byId(DATA.athletes,id);
    seasons.querySelectorAll('input').forEach(box=>{box.checked=box.defaultChecked});
    showExample();
    showGroup(athlete?.gender||document.querySelector('input[name=gender]:checked')?.value);
    modal.showModal();modal.scrollTop=0;
  }
  document.querySelectorAll('[data-standards]').forEach(b=>{b.setAttribute('aria-haspopup','dialog');b.onclick=open});
  if(location.hash==='#standards')open();
  window.addEventListener('hashchange',()=>{if(location.hash==='#standards'&&!modal.open)open()});
})();
