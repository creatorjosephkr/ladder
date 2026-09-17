const $=id=>document.getElementById(id),canvas=$('board'),ctx=canvas.getContext('2d');
const colors=['#edc16c','#93bdf5','#dd92ab','#9bc777','#b19ae4','#73c7c3','#e38e65','#d7da85','#8e9cea','#d888c7','#73b9a0','#dad2bb'];
let names=['용사 1','용사 2','용사 3','용사 4','용사 5','용사 6'],state='ready',speed=1,elapsed=0,roundIndex=0,total=2,allowDuplicate=false,winners=[],roundWinners=[],actors=[],bridges=[],routes=[],endpoints=[],last=0,muted=false,played=new Set(),audio,musicTimer,musicStep=0;
const rows=10,top=142,bottom=548,rowY=r=>top+38+r*36;
const START_INTERVAL = 5;
let allArrivedAt = null;
const JOBS = [
 {id:'warrior',name:'전사',color:'#a9c6db'},
 {id:'fire',name:'화염 마법사',color:'#f19a64'},
 {id:'lightning',name:'번개 마법사',color:'#c9a1ff'},
 {id:'fighter',name:'격투가',color:'#eecc73'},
 {id:'barbarian',name:'바바리안',color:'#cf9671'}
];
let jobs=[],roundPlans=[],prizeLanes=[];
function assignJobs(){jobs=names.map((_,i)=>jobs[i]??random(JOBS.length))}
function monsterVisible(bridge,time){return bridge?.type===2 && bridge.windows.some(w=>time>=w.start&&time<w.end)}
function makeWindows(){let t=3+random(150)/10;const windows=[];while(t<1200){const end=t+5+random(90)/10;windows.push({start:t,end});t=end+3+random(130)/10}return windows}
function resetActors(){actors=routes.map((path,i)=>({path,i,job:jobs[i],x:path[0].x,y:top,event:null,startAt:i*START_INTERVAL,started:false,arrived:false,segment:0,segmentTime:0,entered:-1,travelTime:0,restarts:0,cleared:new Set(),lost:new Set(),combat:null,cooldown:0}))}
function prepareGame(){
 if(state==='running')return;
 state='ready';elapsed=0;roundIndex=0;assignJobs();
 total=Math.max(1,Math.min(Math.floor(+$('prizes').value)||1,$('duplicate').checked?30:names.length));
 allowDuplicate=$('duplicate').checked;
 roundPlans=[];prizeLanes=[];roundWinners=[];
 let pool=names.map((_,i)=>i);
 for(let r=0;r<total;r++){
  generate();
  const pick=random(pool.length),winner=pool[pick];
  roundWinners.push(winner);prizeLanes.push(endpoints[winner]);
  if(!allowDuplicate)pool.splice(pick,1);
  roundPlans.push({bridges,routes,endpoints});
 }
 loadRound(0);
 $('results').hidden=true;$('ready').hidden=false;$('status').textContent='출발 준비';
 $('round').textContent='THE MOSSY DUNGEON';$('seed').textContent='5초 간격 출발';
 $('prizePreview').textContent=prizeLanes.map((lane,i)=>`${i+1}회: ${lane+1}번 상자`).join(' · ');
}
function loadRound(index){({bridges,routes,endpoints}=roundPlans[index]);resetActors()}

function random(n){const a=new Uint32Array(1),limit=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=limit);return a[0]%n}
function laneX(i){return 115+i*770/(names.length-1)}
let arcadeCredit = 0;
function insertCoin() {
  if ($('arcadeScreen').hidden || arcadeCredit > 0) return;
  arcadeCredit = 1;
  initAudio();
  const volume = .13 * +$('fxVolume').value / 100;
  tone(988, .1, 'square', volume);
  tone(1319, .22, 'square', volume, .1);
  $('credits').textContent = '01';
  $('coinPrompt').textContent = 'PRESS START';
  $('arcadeStart').disabled = false;
  $('insertCoin').disabled = true;
  $('arcadeStart').focus();
}
function enterArcade() {
  if (arcadeCredit < 1 || $('arcadeScreen').hidden) return;
  arcadeCredit--;
  $('credits').textContent = '00';
  $('arcadeStart').disabled = true;
  fx('win');
  $('arcadeScreen').hidden = true;
  $('gameScreen').hidden = false;
  $('count').focus({preventScroll:true});
}
$('insertCoin').onclick = insertCoin;
$('arcadeStart').onclick = enterArcade;
$('arcadeScreen').addEventListener('keydown', event => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key.toLowerCase() === 'c') { event.preventDefault(); insertCoin(); }
  if (event.key === 'Enter' && event.target.tagName !== 'BUTTON') { event.preventDefault(); enterArcade(); }
});
// Keep keyboard shortcuts available before the first click.
$('arcadeScreen').tabIndex = -1;
$('arcadeScreen').focus({preventScroll:true});
function save(){try{localStorage.setItem('ladder-settings',JSON.stringify({names,prizes:$('prizes').value,duplicate:$('duplicate').checked,music:$('musicVolume').value,fx:$('fxVolume').value}))}catch{}}
try{const s=JSON.parse(localStorage.getItem('ladder-settings'));if(s&&Array.isArray(s.names)&&s.names.length>=2&&s.names.length<=12){names=s.names.map((n,i)=>String(n).slice(0,14)||`용사 ${i+1}`);$('count').value=names.length;$('prizes').value=Math.min(30,Math.max(1,Number(s.prizes)||2));$('duplicate').checked=!!s.duplicate;$('musicVolume').value=s.music??25;$('fxVolume').value=s.fx??50}}catch{}
function renderNames(){if(state==='done'){state='ready';$('results').hidden=true;$('ready').hidden=false;$('status').textContent='출발 준비';$('round').textContent='THE MOSSY DUNGEON';$('seed').textContent='5초 간격 출발'}const root=$('names');root.replaceChildren();names.forEach((name,i)=>{const label=document.createElement('label');label.className='name';const dot=document.createElement('i');dot.style.background=colors[i];const input=document.createElement('input');input.value=name;input.maxLength=14;input.setAttribute('aria-label',`참가자 ${i+1} 이름`);input.addEventListener('input',()=>{names[i]=input.value;save()});label.append(dot,input);root.append(label)});$('prizes').max=$('duplicate').checked?30:names.length;if(+$('prizes').value>+$('prizes').max)$('prizes').value=$('prizes').max;prepareGame()}
function changeCount(n){if(state==='running')return;n=Math.min(12,Math.max(2,Math.round(n)||2));names=Array.from({length:n},(_,i)=>names[i]??`용사 ${i+1}`);$('count').value=n;renderNames();save()}
$('less').onclick=()=>changeCount(names.length-1);$('more').onclick=()=>changeCount(names.length+1);$('count').onchange=e=>changeCount(+e.target.value);$('duplicate').onchange=()=>{renderNames();save()};$('prizes').onchange=()=>{save();prepareGame()};
// A bridge has one outcome for this round. Crossing swaps two lanes; a
// retreat keeps both lanes unchanged, preserving distinct final destinations.
function generate() {
  // Alternate disjoint lane pairs by row: neighboring bridges can never
  // share a junction. Every adjacent pair receives at least three links.
  bridges = [];
  for (let lane = 0; lane < names.length - 1; lane++) {
    const available = Array.from({length: rows / 2}, (_, i) => i * 2 + lane % 2);
    for (let i = available.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [available[i], available[j]] = [available[j], available[i]];
    }
    const count = 3 + random(3);
    available.slice(0, count).forEach((row, index) => {
      bridges.push({row, lane, type: index % 3, windows: makeWindows()});
    });
  }
  bridges.sort((a, b) => a.row - b.row || a.lane - b.lane);
  routes = []; endpoints = [];
  for (let start = 0; start < names.length; start++) {
    let lane = start;
    const path = [{x: laneX(start), y: top, event: null, at: 0}];
    const add = (x, y, event = null, duration = null, bridgeId = null) => {
      const from = path[path.length - 1];
      path.push({x, y, event, bridgeId, at: from.at + (duration ?? Math.max(.18, Math.hypot(x-from.x, y-from.y)/65))});
    };
    for (let row = 0; row < rows; row++) {
      const y = rowY(row);
      add(laneX(lane), y);
      const bridge = bridges.find(b => b.row === row && (lane === b.lane || lane === b.lane + 1));
      if (!bridge) continue;
      const origin = lane;
      const target = lane === bridge.lane ? lane + 1 : lane - 1;
      const middle = (laneX(lane) + laneX(target)) / 2;
      if (bridge.type === 1) {
        add(middle, y, 'return');
        add(laneX(origin), y, 'retreat');
        add(laneX(origin), y + 18, 'alternate');
      } else if (bridge.type === 2) {
        const encounter = middle + (laneX(origin) < middle ? -21 : 21);
        add(encounter, y, 'encounter', null, bridges.indexOf(bridge));
        lane = target;
        add(laneX(lane), y, 'pass');
      } else {
        lane = target;
        add(laneX(lane), y);
        // Collapse only after reaching the destination ladder. The fall is
        // vertical onto its next rung, never an off-bridge sideways arc.
        add(laneX(lane), y + 18, 'fall', .45);
      }
    }
    add(laneX(lane), bottom);
    routes.push(path); endpoints.push(lane);
  }
  resetActors();
}

function notifySegment(actor, segment) {
  const messages = {
    fall: '발판이 무너졌다! 아래 발판에 착지합니다.',
    return: '다리가 끊어졌다! 갈림길로 되돌아갑니다.',
    fight: '몬스터 출현! 전투 중…',
    victory: '전투 승리! 몬스터를 지나갑니다.',
    defeat: '전투 패배! 처음 출발점에서 다시 시작합니다.',
    alternate: '다른 길로! 세로 사다리를 따라 우회합니다.'
  };
  if (!messages[segment.event]) return;
  const key = actor.i + ':' + actor.restarts + ':' + actor.segment;
  if (played.has(key)) return;
  played.add(key);
  announce(`${names[actor.i]} · ${messages[segment.event]}`);
  if (segment.event === 'victory') fx('win');
  else if (segment.event === 'defeat') fx('return');
  else if (['fall', 'return', 'fight'].includes(segment.event)) fx(segment.event);
}

function startCombat(actor,bridgeId){
 const won=actor.lost.has(bridgeId)||actor.restarts>=2||random(100)<60;
 actor.combat={bridgeId,won,time:0};actor.event='fight';
 announce(`${names[actor.i]} · ${JOBS[actor.job].name}, 몬스터와 전투!`);fx('fight');
}
function updateActor(actor,seconds=0){
 let remaining=seconds,guard=0;
 while(remaining>0 && !actor.arrived && guard++<1000){
  if(actor.cooldown>0){const use=Math.min(remaining,actor.cooldown);actor.cooldown-=use;remaining-=use;actor.event='restart';continue}
  if(actor.combat){
   const combat=actor.combat,boundary=combat.time<1.6?1.6:2.4;
   const use=Math.min(remaining,boundary-combat.time);combat.time+=use;remaining-=use;
   actor.event=combat.time<1.6?'fight':combat.won?'victory':'defeat';
   if(combat.time===1.6){fx(combat.won?'win':'return');announce(`${names[actor.i]} · ${combat.won?'승리! 계속 전진합니다.':'패배! 출발점으로 귀환합니다.'}`)}
   if(combat.time>=2.4){
    actor.combat=null;
    if(combat.won){actor.cleared.add(combat.bridgeId)}
    else{actor.lost.add(combat.bridgeId);actor.restarts++;actor.segment=0;actor.segmentTime=0;actor.entered=-1;actor.travelTime=0;actor.x=laneX(actor.i);actor.y=top;actor.cooldown=1.2;actor.event='restart'}
   }
   continue;
  }
  const from=actor.path[actor.segment],to=actor.path[actor.segment+1];
  if(!to){actor.arrived=true;actor.event=null;actor.x=from.x;actor.y=bottom;break}
  if(actor.entered!==actor.segment){actor.entered=actor.segment;notifySegment(actor,to)}
  const duration=to.at-from.at,use=Math.min(remaining,Math.max(0,duration-actor.segmentTime));
  actor.segmentTime+=use;actor.travelTime+=use;remaining-=use;
  const progress=Math.min(1,actor.segmentTime/duration);
  actor.x=from.x+(to.x-from.x)*progress;
  actor.y=from.y+(to.y-from.y)*(to.event==='fall'?progress*progress:progress);
  actor.event=to.event==='encounter'?null:to.event;
  if(actor.segmentTime>=duration-1e-8){
   actor.x=to.x;actor.y=to.y;actor.segment++;actor.segmentTime=0;
   if(to.event==='encounter'&&!actor.cleared.has(to.bridgeId)&&monsterVisible(bridges[to.bridgeId],elapsed))startCombat(actor,to.bridgeId);
   if(actor.segment===actor.path.length-1){actor.arrived=true;actor.event=null}
  }
 }
}

function advanceSimulation(dt) {
  const previous = elapsed;
  elapsed += dt;
  for (const actor of actors) {
    if (elapsed < actor.startAt) continue;
    if (!actor.started) {
      actor.started = true;
      announce(`${names[actor.i]} 출발! (${actor.i + 1}/${names.length})`);
    }
    // Launches use real elapsed seconds. Speed changes affect movement only.
    const activeSeconds = Math.max(0, elapsed - actor.startAt) - Math.max(0, previous - actor.startAt);
    updateActor(actor,activeSeconds * speed);
  }
  const next = actors.find(actor => !actor.started);
  $('seed').textContent = next
    ? `다음: ${names[next.i]} · ${Math.ceil(next.startAt - elapsed)}초`
    : `도착 ${actors.filter(actor => actor.arrived).length}/${names.length}`;
  const winner = actors[roundWinners[roundIndex]];
  if (winner?.arrived && !played.has('arrival')) {
    played.add('arrival'); fx('win');
    announce(`${names[winner.i]} 님이 ${roundIndex + 1}번째 보물을 발견했습니다!`);
  }
  if (actors.every(actor => actor.arrived)) {
    if (allArrivedAt === null) allArrivedAt = elapsed;
    if (elapsed - allArrivedAt >= 2) completeRound();
  }
}
function initAudio(){try{
 audio??=new(window.AudioContext||window.webkitAudioContext)();audio.resume();
 if(!musicTimer)musicTimer=setInterval(()=>{
  if(muted)return;
  const waiting=state!=='running';
  const melody=waiting?[261.63,329.63,392,523.25,440,392,329.63,293.66,261.63,392,329.63,523.25,493.88,392,329.63,293.66]:[220,261.63,329.63,293.66,220,196,164.81,196,220,261.63,392,329.63,293.66,261.63,196,164.81];
  tone(melody[musicStep++%melody.length],waiting?.42:.23,'triangle',.065*+$('musicVolume').value/100);
  if(musicStep%4===0)tone(waiting?130.81:110,.5,'sine',.07*+$('musicVolume').value/100);
 },300)
}catch{}}

function tone(freq,duration,type='square',volume=.06,delay=0){if(!audio||muted||volume<=0)return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+delay;o.type=type;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+duration)}
function fx(type){const v=.12*+$('fxVolume').value/100;if(type==='fight'){tone(130,.09,'sawtooth',v);tone(310,.08,'square',v,.1)}else if(type==='fall'){[260,150,70].forEach((f,i)=>tone(f,.13,'sawtooth',v,i*.08))}else if(type==='return'){tone(400,.13,'triangle',v);tone(220,.2,'triangle',v,.12)}else [523,659,784,1046].forEach((f,i)=>tone(f,.35,'triangle',v,i*.12))}
$('mute').onclick=()=>{muted=!muted;$('mute').textContent=muted?'♫ 소리 꺼짐':'♫ 소리 켜짐';if(!muted)initAudio()};$('musicVolume').onchange=save;$('fxVolume').onchange=save;
function announce(text){$('activity').textContent='✦  '+text}
function lock(value){$('settings').querySelectorAll('input,button').forEach(x=>x.disabled=value);$('skip').disabled=!value}
$('settings').onsubmit=e=>{
 e.preventDefault();if(state==='running')return;
 if(state==='done'){jobs=[];prepareGame();announce('새 당첨 위치를 확인한 뒤 원정 시작을 눌러주세요.');return}
 names=names.map((n,i)=>n.trim()||`용사 ${i+1}`);
 if(!roundPlans.length)prepareGame();
 winners=[];save();initAudio();roundIndex=0;state='running';
 $('results').hidden=true;$('ready').hidden=true;lock(true);beginRound();
};
function beginRound(){loadRound(roundIndex);elapsed=0;allArrivedAt=null;played.clear();last=performance.now();$('status').textContent='원정 진행 중';$('round').textContent=`ROUND ${roundIndex+1} / ${total} · 당첨 ${prizeLanes[roundIndex]+1}번`;announce(`${roundIndex+1}회 당첨은 ${prizeLanes[roundIndex]+1}번 상자! 발판 생성, 5초 간격 출발!`);advanceSimulation(0)}
$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;$('speed').textContent=speed+'× 속도'};
function completeRound(){winners.push(roundWinners[roundIndex]);fx('win');if(++roundIndex<total){beginRound()}else finish()}
function finish(){state='done';lock(false);$('status').textContent='원정 완료';$('round').textContent=`${total}개의 보물 발견`;$('results').hidden=false;const counts=new Map();winners.forEach(i=>counts.set(i,(counts.get(i)||0)+1));$('winners').replaceChildren();for(const [i,n]of counts){const el=document.createElement('div');el.className='winner';el.style.borderColor=colors[i]+'70';el.append(document.createTextNode(names[i]));const badge=document.createElement('b');badge.textContent=`보물 ${n}개`;el.append(badge);$('winners').append(el)}announce('모험 완료! 아래에서 보물의 주인공을 확인하세요.');}
$('skip').onclick=()=>{if(state!=='running')return;winners=[...roundWinners];roundIndex=total-1;for(const actor of actors){actor.started=true;actor.arrived=true;actor.travelTime=actor.path.at(-1).at;actor.x=actor.path.at(-1).x;actor.y=bottom;actor.event=null;actor.combat=null}fx('win');finish()};
$('again').onclick=()=>{state='ready';$('results').hidden=true;$('ready').hidden=false;$('status').textContent='출발 준비';$('round').textContent='THE MOSSY DUNGEON';$('seed').textContent='5초 간격 출발';jobs=[];prepareGame();announce('새 원정대를 꾸리거나 같은 멤버로 다시 출발하세요.');$('settings').scrollIntoView({behavior:'smooth',block:'center'})};
$('copy').onclick=async()=>{const text=[`사다리 원정대 · 총 ${total}회 추첨`,...$('winners').children].map(x=>typeof x==='string'?x:x.textContent).join('\n');try{await navigator.clipboard.writeText(text);$('copy').textContent='복사 완료';setTimeout(()=>$('copy').textContent='결과 복사',1600)}catch{announce('복사 권한이 없어요. 결과를 직접 선택해 복사해주세요.')}};
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),w,h)}
function pixelHero(x,y,color,t,event,job=0,facing=1){
 x=Math.round(x);y=Math.round(y);ctx.save();ctx.translate(x-16,y-44);if(facing<0){ctx.translate(32,0);ctx.scale(-1,1)}
 const role=JOBS[job].id,p=4,robe=job===1||job===2;
 const sprite=['..hhhh..','.hhhhhh.','.hhsssh.','..seses.','..ssss..','.cccccc.','wccccccw','w.cccc.w','..bbbb..','..b..b..','..k..k..'];
 const palette={h:color,s:'#efc49c',e:'#17212a',c:robe?JOBS[job].color:color,b:robe?JOBS[job].color:'#384657',k:'#b2b9af',w:role==='fighter'?'#db685b':'#a6b4c1'};
 sprite.forEach((row,r)=>[...row].forEach((s,c)=>{if(palette[s])rect(c*p,r*p,p,p,palette[s])}));
 if(role==='warrior'){rect(28,18,3,23,'#cadce8');rect(24,34,11,3,'#d1bb79');rect(-4,24,9,13,'#69869b')}
 if(robe){rect(8,-8,16,8,JOBS[job].color);rect(12,-16,8,8,JOBS[job].color);rect(3,0,26,4,JOBS[job].color);rect(31,18,3,25,'#9d7959');rect(28,12,9,9,role==='fire'?'#ffb759':'#bad5ff')}
 if(role==='fighter'){rect(0,0,32,4,'#cc5e51');rect(-5,23,9,9,'#e99860');rect(28,23,9,9,'#e99860');rect(7,30,18,4,'#d95849')}
 if(role==='barbarian'){rect(7,23,19,8,'#d8a37d');rect(0,-5,5,10,'#ded3b1');rect(27,-5,5,10,'#ded3b1');rect(31,14,4,29,'#9a7147');rect(24,12,20,11,'#bec5c9');rect(20,15,7,10,'#8d999f')}
 if(event==='fight'){
  const pulse=Math.sin(t*22),reach=35+Math.round((pulse+1)*5);
  if(role==='fire'){rect(reach,12,14,14,'#ff673c');rect(reach+3,7,8,18,'#ffc05a');rect(reach+5,14,5,8,'#fff0a0')}
  else if(role==='lightning'){ctx.strokeStyle='#eee6ff';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(33,14);ctx.lineTo(48,5);ctx.lineTo(44,20);ctx.lineTo(59,14);ctx.lineTo(52,33);ctx.stroke()}
  else if(role==='fighter'){rect(reach,22,12,9,'#efb782');rect(reach+14,18,3,5,'#fff0ba');rect(reach+18,27,6,3,'#fff0ba')}
  else if(role==='barbarian'){rect(reach,4,5,32,'#a47a4e');rect(reach-7,3,22,13,'#e0e6e7')}
  else{rect(reach,8,3,26,'#fff2b4')}
 }
 ctx.restore();
}

function slime(x,y,t){const b=Math.sin(t*5)*2;rect(x-15,y-4+b,30,12,'#75a967');rect(x-11,y-10+b,22,8,'#a6d087');rect(x-8,y-3+b,4,4,'#263d36');rect(x+5,y-3+b,4,4,'#263d36');rect(x-4,y+5+b,8,2,'#48694e')}
function chest(x,y,open){rect(x-18,y,36,22,'#513c2c');rect(x-18,y-4,36,11,open?'#f2c467':'#a57a45');rect(x-18,y+8,36,4,'#d3a65f');rect(x-4,y+5,8,11,'#f7d278');rect(x-18,y+20,36,4,'#26302e');if(open){rect(x-12,y-17,24,10,'#edc573');for(let j=0;j<5;j++)rect(x-20+j*10,y-25-Math.sin(performance.now()/250+j)*8,3,3,'#f6d990')}}
function draw(t){ctx.clearRect(0,0,1000,660);rect(0,0,1000,660,'#122027');for(let r=0;r<14;r++)for(let c=0;c<17;c++){let x=c*64+(r%2? -32:0),y=r*49;rect(x+2,y+2,60,45,(r+c)%3===0?'#1a2a30':'#17272e');rect(x+5,y+42,54,3,'#142229')}rect(0,0,45,660,'#15272a');rect(955,0,45,660,'#15272a');for(let j=0;j<11;j++){rect(0,j*64,54,12,'#253b39');rect(946,j*64+25,54,12,'#253b39');rect(0,j*64+12,randomVisual(j)*3+12,15,'#34493a');rect(965,j*64,35,10,'#334638')}for(const x of [66,934]){rect(x-4,255,8,26,'#654a35');rect(x-8,240,16,19,'#d8994c');rect(x-4,235+Math.sin(t*9)*3,8,19,'#f3d27d');const g=ctx.createRadialGradient(x,250,5,x,250,85);g.addColorStop(0,'#e3a94820');g.addColorStop(1,'#e3a94800');ctx.fillStyle=g;ctx.fillRect(x-85,165,170,170)}
for(let i=0;i<names.length;i++){const x=laneX(i);rect(x-7,top,4,bottom-top,'#49594d');rect(x+6,top,4,bottom-top,'#49594d');for(let y=top;y<bottom;y+=16)rect(x-7,y,17,3,'#6a7560');ctx.font='500 14px sans-serif';ctx.textAlign='center';ctx.fillStyle=colors[i];let label=names[i]||`용사 ${i+1}`;if(names.length>8&&label.length>5)label=label.slice(0,5)+'…';ctx.fillText(label,x,83);ctx.font='10px sans-serif';ctx.fillStyle=JOBS[jobs[i]].color;ctx.fillText(JOBS[jobs[i]].name,x,96);
const winning=(state==='ready'?prizeLanes.includes(i):prizeLanes[Math.min(roundIndex,total-1)]===i);
if(winning){rect(x-24,562,48,34,'#edcb6433');ctx.fillStyle='#f6d787';ctx.font='bold 12px sans-serif';ctx.fillText('당첨',x,615)}
chest(x,570,(state==='done'||actors[roundWinners[roundIndex]]?.arrived)&&winning);ctx.font='10px sans-serif';ctx.fillStyle='#c1c9bd';ctx.fillText(`${i+1}번`,x,601);}

if(state!=='ready')for(const b of bridges){ctx.globalAlpha=Math.min(1,elapsed/.7);let x=laneX(b.lane),x2=laneX(b.lane+1),y=rowY(b.row);rect(x,y,x2-x,10,'#544b3e');for(let p=x+3;p<x2;p+=13){rect(p,y,Math.min(10,x2-p),10,b.type===0?'#a47a54':b.type===1?'#79668d':'#727459')}if(b.type===0){rect((x+x2)/2,y,3,10,'#272b29')}else if(b.type===1){rect((x+x2)/2-4,y,8,10,'#142229')}ctx.globalAlpha=1;}
if(state==='running')for(const b of bridges){const engaged=actors.some(a=>a.combat?.bridgeId===bridges.indexOf(b));if(monsterVisible(b,elapsed)||engaged){const x=(laneX(b.lane)+laneX(b.lane+1))/2;slime(x,rowY(b.row)-8,t)}}
for (const a of actors) {
  const event = a.event;
  const x = a.x;
  if (event === 'alternate' || event === 'retreat') {
    rect(a.x-16, a.y-44, 32, 44, '#caf58a25');
  }
  ctx.globalAlpha = state === 'running' && !a.started ? .45 : 1;
  rect(x-12, a.y, 24, 4, '#0c161a80');
  const enemy=a.combat?bridges[a.combat.bridgeId]:null;
  const targetX=enemy?(laneX(enemy.lane)+laneX(enemy.lane+1))/2:(a.path[a.segment+1]?.x??a.x);
  pixelHero(x, a.y, colors[a.i], a.started && !a.arrived ? t : 0, event,a.job,targetX<a.x?-1:1);
  ctx.globalAlpha = 1;
  let badge = '';
  if (state === 'running' && !a.started) badge = `${Math.ceil(a.startAt-elapsed)}초 후`;
  else if (event === 'fight') badge = '전투 중';
  else if (event === 'victory') badge = '승리!';
  else if (event === 'restart') badge = `재출발 ${a.restarts}회`;
  else if (event === 'defeat') badge = '패배';
  else if (event === 'retreat') badge = '되돌아가기';
  else if (event === 'alternate') badge = '우회';
  else if (a.arrived) badge = '도착';
  if (badge) {
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    const width = ctx.measureText(badge).width + 10;
    const badgeY = !a.started && state === 'running' ? a.y + 10 : a.y - 65;
    rect(x-width/2, badgeY, width, 18, '#10191fe8');
    ctx.fillStyle = event === 'defeat' ? '#f39b94' : event === 'victory' ? '#caf58a' : '#d1dcd8';
    ctx.fillText(badge, x, badgeY+13);
  }
}
for(let j=0;j<16;j++){let x=(j*173+Math.sin(t*.5+j)*15)%1000,y=(j*79+t*7)%660;rect(x,y,2,2,'#b4d78350')}rect(0,626,1000,34,'#1f302d');for(let j=0;j<25;j++){rect(j*43,622,37,8,'#354636');rect(j*43+8,618,12,7,'#43563c')}}
function randomVisual(i){return (i*13+7)%9}
function frame(time) {
  const dt = last ? Math.max(0, (time-last)/1000) : 0;
  last = time;
  if (state === 'running') advanceSimulation(dt);
  if (!$('gameScreen').hidden) draw(time/1000);
  requestAnimationFrame(frame);
}
renderNames();requestAnimationFrame(frame);

if(document.modelContext?.registerTool){try{Promise.resolve(document.modelContext.registerTool({name:'read_expedition',description:'현재 원정 상태와 완료된 당첨 결과를 확인합니다.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:true},execute(input){if(!input||typeof input!=='object'||Object.keys(input).length)throw new Error('입력은 빈 객체여야 합니다.');return {state,participants:[...names],actors:actors.map(a=>({name:names[a.i],started:a.started,arrived:a.arrived,event:a.event,job:JOBS[a.job].name,restarts:a.restarts,startsIn:Math.max(0,a.startAt-elapsed)})),round:Math.min(roundIndex+1,total),total,winners:winners.map(i=>({participant:i+1,name:names[i]}))}}})).catch(()=>{})}catch{}}
