'use strict';
pairing.register(({id,uid,send,same,canOpen})=>{
 const style=document.createElement('style');
 style.textContent=".duoTop{display:inline-flex;align-items:center;gap:.48em;color:var(--acid);letter-spacing:.1em;font-weight:800;font-size:.87em;margin-bottom:.66em}\n.duoTop:before{content:\"\";width:.58em;height:.58em;background:currentColor;border-radius:50%;box-shadow:0 0 .8em currentColor}\n.duoTop.wait{color:#ffd164}\n.duoBody{font-size:.96em;margin:.8em auto 1em;max-width:29em;min-height:1.55em}\n.roleMenu .duoChoice{padding:1.24em .4em}\n.roleMenu .sideA,.matchTeams .sideA{color:var(--acid)}\n.roleMenu .sideB,.matchTeams .sideB{color:#5bdfff}\n.matchTeams{display:flex;align-items:center;justify-content:space-around;margin:1.3em 0;background:#0003;padding:1.15em .1em;border-radius:1em}\n.matchTeams>div{flex:1}\n.matchTeams b{display:block;font-size:1.3em}\n.matchTeams small{font-size:.86em;color:#becdc9;margin-top:.28em;display:block}\n.matchTeams em{color:#778c88;font:italic 900 1.25em Arial}\n.matchTeams .ready small{color:#d3ff50}\n#countdown{font:italic 1000 5.3em/.98 \"Arial Black\",Arial,sans-serif;color:var(--acid);text-shadow:0 .03em .4em #d0ff3244;margin:.16em 0}\n#peerReady:disabled{opacity:.62}\nbody[data-linked] #split,body[data-linked] #shade1{display:none}\nbody[data-linked] #hud .opponent{left:auto;right:var(--edge);text-align:right}\nbody[data-linked] #hud .opponent .value{flex-direction:row-reverse}\nbody[data-linked] .opponent strong{color:#61dbff}\nbody[data-linked] #p0 .value span,body[data-linked=\"1\"] .opponent strong{color:var(--acid)}\nbody[data-linked=\"1\"] #p0 .value span,body[data-linked=\"1\"] #p0 .value strong{color:#61dbff}\nbody[data-linked][data-state=play] nav{top:auto;bottom:3vh;right:var(--edge);transform:none}\nbody[data-linked] .meter i{width:min(18vw,27vh)}\n#linkedFallback{min-height:2.6em;text-decoration:underline;text-underline-offset:.3em;margin:.62em auto -.6em;font-size:.9em;color:#cad7d1}\n@media(max-aspect-ratio:6/5){body[data-linked] #hud .opponent .value{flex-direction:column}}\n";
 document.head.appendChild(style);
 const names=['中控','副驾'];
 const validRole=x=>x===0||x===1;
 const tag=(s,wait=false)=>'<div class="duoTop'+(wait?' wait':'')+'">'+s+'</div>';
 const note=s=>'<p class="duoBody">'+s+'</p>';
 const bar=(a,b)=>'<div class="bottom">'+a+(b||'')+'</div>';
 const fallback=()=>'<button id="linkedFallback">改玩同屏对战</button>';
 const limit=1900;
 let phase='',host=false,role=0,room='',peer='',ignored='',started=0;
 let remote=null,lastSeen=0,lastAck=0,lastSent=0,lastUI='',timer=0,lastScore=-1;
 let ready=false,plan=null,rev=0,round=0,activeRound=0,steps=0,origin=0,completed=false;
 let roll,bonusRoll;
 const now=()=>Date.now();
 const fresh=()=>!!remote&&now()-lastSeen<limit&&now()-lastAck<limit&&remote.visible;
 const isOffer=m=>m.type==='offer'&&validRole(m.role)&&typeof m.room==='string'&&m.room.length<140;
 const local=()=>linked&&activeRound===round?players[0]:null;
 const metrics=p=>p?[p.score,p.count,p.record,p.frenzies,p.giantHits]:[0,0,0,0,0];
 const safeMetrics=a=>Array.isArray(a)&&a.length===5&&a.every(v=>Number.isSafeInteger(v)&&v>=0&&v<1e9);
 function randomStream(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 }
 function sendState(){
  lastSent=now();
  if(phase==='offer'){send('offer',{role,room});return}
  if(phase==='join'){send('join',{role,room},peer);return}
  if(!peer||!room||!phase||phase==='invite'||phase==='gone')return;
  send('sync',{role,room,phase,rev,round,visible:lifecycle.available,ack:lastSeen,
    ready:ready&&assets.ready,steps,metrics:metrics(local()),end:completed,
    plan:host&&(phase==='count'||phase==='play'||phase==='paused')?plan:null},peer)
 }
 function reset(tell=true){
  if(tell&&room&&phase!=='invite'){
   if(phase==='offer')send('cancel',{room});
   else if(peer)send('leave',{room},peer)
  }
  clearInterval(timer);timer=0;ignored=room||ignored;
  const played=!!linked;
  linked=null;delete document.body.dataset.linked;
  phase=peer=room=lastUI='';remote=plan=null;rev=round=activeRound=steps=0;
  ready=completed=host=false;lastSent=lastAck=lastSeen=0;lastScore=-1;
  if(played)home();
  else{$('modal').hidden=true;$('bar').hidden=false}
 }
 function close(){reset()}
 function roles(){
  if(phase)reset();
  phase='roles';ignored='';
  panel(title('选择本屏位置')+note('两块屏都打开切水果，另一屏收到邀请后点「加入对战」。')+
   '<div class="roleMenu"><button class="duoChoice sideA" id="center"><b>我是中控屏</b><span>左边屏幕</span></button>'+
   '<button class="duoChoice sideB" id="passenger"><b>我是副驾屏</b><span>右边屏幕</span></button></div>'+fallback());
  $('center').onclick=()=>offer(0);$('passenger').onclick=()=>offer(1);
  $('linkedFallback').onclick=same
 }
 function clock(){
  clearInterval(timer);lastUI='';started=now();timer=setInterval(pump,100);
  pump()
 }
 function offer(side){
  if(phase)reset();
  sound.init();role=side;host=true;phase='offer';room=uid();
  clock()
 }
 function invite(m){
  if(phase==='offer')send('cancel',{room});
  phase='invite';host=false;peer=m.from;room=m.room;role=1-m.role;lastSeen=now();
  clock()
 }
 function join(){
  if(phase!=='invite')return;
  sound.init();phase='join';started=now();lastUI='';sendState();display()
 }
 function quitNotice(){
  if(phase==='result'){peer='';remote=null;clearInterval(timer);display();return}
  if(linked&&(state==='play'||state==='finish')){state='paused';pointers.clear()}
  phase='gone';lastUI='';clearInterval(timer);display()
 }
 function receive(m){
  if(isOffer(m)){
   if(m.room===ignored||document.hidden)return;
   if(phase==='invite'&&m.room===room&&m.from===peer){lastSeen=now();return}
   if(phase==='offer'){
    if(m.role===role){
     if($('waitText'))$('waitText').textContent='两边选了相同位置，请在一边切换屏幕。';
     return
    }
    // Simultaneous invitations converge on one coordinator.
    if(m.from<id){invite(m);join()}
   }else if((!phase&&canOpen())||phase==='roles')invite(m);
   return
  }
  if(!room||m.room!==room||phase==='gone')return;
  if(m.type==='cancel'&&m.from===peer&&(phase==='invite'||phase==='join')){reset(false);return}
  if(m.type==='join'&&host&&m.role===1-role){
   if(phase==='offer'){
    peer=m.from;phase='ready';started=now();lastUI='';ready=false;
    sendState();display()
   }else if(peer===m.from)sendState();
   else send('leave',{room},m.from);
   return
  }
  if(m.from!==peer||m.to!==id)return;
  if(m.type==='leave'){quitNotice();return}
  if(m.type!=='sync'||!safeMetrics(m.metrics)||m.role!==1-role||!Number.isInteger(m.rev)||m.rev<rev||!Number.isInteger(m.steps)||m.steps<0||m.steps>5400)return;
  const justJoined=phase==='join';
  if(justJoined){phase='ready';ready=false;lastUI='';started=now()}
  lastSeen=now();
  if(m.ack&&m.ack<=lastSeen)lastAck=Math.max(lastAck,m.ack);
  remote=m;
  if(!host&&m.rev>rev&&m.plan&&m.plan.rev===m.rev&&Number.isInteger(m.plan.seed)&&
     Number.isFinite(m.plan.at)&&Number.isInteger(m.plan.base)&&m.plan.base>=0&&m.plan.base<=5400){
    adopt(m.plan);
    if(!lifecycle.available||!assets.ready)pause()
  }
  if(m.rev===rev){
   if((phase==='play'||phase==='count')&&(m.phase==='paused'||!m.visible))pause();
   // A pause exactly at the 90s boundary can arrive after the peer's last
   // frame. Finish the shared time line before comparing final scores.
   if(m.end&&m.round===round&&phase==='paused'&&activeRound===round&&steps>=5250&&lifecycle.available&&fresh()){
    phase='play';state='play';
    while(steps<5400&&state==='play'){steps++;advance(1/60)}
   }
   if(completed&&m.end&&m.round===round)results()
  }
  if(justJoined)sendState();
  display()
 }
 function adopt(next){
  plan=next;rev=next.rev;round=next.round;phase='count';
  ready=false;completed=false;lastUI='';lastScore=-1;
  if(round!==activeRound)steps=0;
  sendState();display()
 }
 function beginCount(){
  const resume=phase==='paused';
  adopt({rev:rev+1,seed:resume?plan.seed:Math.floor(Math.random()*4294967296),
    round:resume?round:round+1,base:resume?Math.max(steps,remote.steps):0,at:now()+3000})
 }
 function run(){
  if(!fresh()||remote.rev!==rev||!lifecycle.available||!assets.ready||now()-plan.at>800){pause();return}
  phase='play';origin=plan.at-plan.base*1000/60;
  if(activeRound!==round){
   roll=randomStream(plan.seed);bonusRoll=randomStream(plan.seed^0x6e5b2d31);
   activeRound=round;steps=0;
   linked=api;document.body.dataset.linked=String(role);
   start('duel')
  }else{
   state='paused';resume()
  }
  sendState()
 }
 function step(){
  if(phase!=='play')return;
  if(!fresh()){pause();return}
  const target=Math.floor((now()-origin)*.06);
  if(target<steps-4||target>steps+150){pause();return}
  // Simulation and fruit draws use a fixed clock. Pointer events, particles
  // and sound still respond immediately on the local screen.
  while(steps<target&&state==='play'){steps++;advance(1/60)}
 }
 function pause(){
  if(phase!=='play'&&phase!=='count')return;
  if(state==='finish'&&activeRound===round)return;
  ready=false;phase='paused';lastUI='';
  if(state==='play'){pointers.clear();state='paused'}
  sendState();display()
 }
 function score(){
  const rival=$('rivalPoints');
  if(rival&&remote)writes(rival,stamp(remote.round===round?remote.metrics[0]:0));
  const p=local();
  if(phase==='play'&&p&&p.score!==lastScore&&now()-lastSent>=60){lastScore=p.score;sendState()}
 }
 function finish(){
  if(completed)return;
  completed=true;state='done';phase='finish';pointers.clear();lastUI='';
  sendState();
  if(remote&&remote.end&&remote.round===round)results();
  else display()
 }
 function results(){
  if(phase!=='finish')return;
  phase='result';ready=false;lastUI='';
  const mine=metrics(local()),other=remote.metrics,ordered=role?[other,mine]:[mine,other];
  const points=ordered.map(p=>p[0]),high=Math.max(...points),total=mine[1]+other[1];
  const best=Math.max(mine[2],other[2]),winner=points[0]===points[1]?-1:points[0]>points[1]?0:1;
  // One write in the shared storage namespace. The peer also tracks it
  // in memory when persistent storage has been disabled.
  if(host||!storage){
   stats.total+=total;stats.bestCut=Math.max(stats.bestCut,best);
   if(high)stats.duel=[{score:high,points,cut:Math.max(...ordered.filter(p=>p[0]===high).map(p=>p[2])),n:total,date:now(),seconds:90},...stats.duel].sort((a,b)=>b.score-a.score).slice(0,10);
   if(host)save()
  }
  sound.chord([330,392,523,659,784,1046]);
  panel(title(winner<0?'平局':names[winner]+'获胜')+'<div class="sub">双屏对战　90 秒</div>'+
   '<div class="pair">'+points.map((v,i)=>'<div><span>'+names[i]+(i===role?' · 我':'')+'</span><div class="bigScore" style="color:'+(i?'#5ce1ff':'var(--acid)')+'">'+stamp(v)+'</div></div>').join('')+'</div>'+
   numbers(['切开水果',stamp(total)],['最高连切',best],['分差',stamp(Math.abs(mine[0]-other[0]))])+
   '<p class="duoNote" id="rematchNote">双方点击再来一局，即可重新开赛</p>'+
   bar(btn('back','返回首页'),btn('again','再来一局',true))+headline,false);
  $('content').querySelector('.credit').onclick=showCreator;
  $('back').onclick=close;$('again').onclick=confirmReady;
  sendState()
 }
 function confirmReady(){
  if(!fresh()||!lifecycle.available)return;
  sound.init();
  if(!assets.ready){assets.prepare();display();return}
  ready=true;sendState();display()
 }
 function display(){
  if(!phase||phase==='roles'||phase==='play')return;
  const connected=fresh(),me=names[role],them=names[1-role],delayed=now()-started>7000;
  if(phase==='result'){
   const a=$('again');
   if(!a)return;
   a.disabled=ready||!connected;
   writes(a,ready?'已准备':'再来一局');
   writes($('rematchNote'),!connected?'对方已离开或连接中断':ready?'等待'+them+'准备':remote.ready?them+'想再来一局':'双方点击再来一局，即可重新开赛');
   return
  }
  const peerReady=connected&&remote.ready&&remote.rev===rev;
  const number=phase==='count'?Math.max(1,Math.ceil((plan.at-now())/1000)):0;
  const key=[phase,connected,delayed,ready,peerReady,assets.ready,assets.failed,number].join('|');
  if(lastUI===key)return;
  lastUI=key;
  switch(phase){
   case 'offer':
    panel(tag('本屏 · '+me,true)+title('等待'+them+'加入')+
     '<p class="duoBody" id="waitText">'+(delayed?'未发现另一屏。请核对游戏版本，确保两屏能互通。':'请在另一块屏打开切水果，收到邀请后点「加入对战」。')+'</p>'+
     bar(btn('changeSide','切换位置'),btn('retryPair','重新邀请',true))+fallback());
    $('changeSide').onclick=roles;$('retryPair').onclick=()=>offer(role);break;
   case 'invite':
    panel(tag('双屏对战')+title(them+'邀请你对战')+note('以'+me+'身份加入，各玩一屏，90 秒比总分。')+
     bar(btn('decline','暂不加入'),btn('accept','加入对战',true)));
    $('accept').onclick=join;$('decline').onclick=close;break;
   case 'join':
    panel(tag('双屏对战',true)+title('正在连接'+them)+note('请保持两个游戏页面都在前台。')+fallback());break;
   case 'count':
    panel(tag('双屏对战 · '+me)+title(plan.base?'准备继续':'准备开切')+'<div id="countdown">'+number+'</div>'+bar(btn('pauseCount','暂停倒计时')),false);
    $('pauseCount').onclick=pause;break;
   case 'finish':
    panel(title('正在核对比分')+note(connected?'等待另一屏完成结算':'请让两块屏幕都回到游戏')+bar(btn('exitPair','返回首页')),false);
    $('exitPair').onclick=close;break;
   case 'gone':
    panel(title('对方已退出')+note('本局不判胜负，不计入排行榜。')+bar(btn('exitPair','返回首页'),btn('retryPair','重新配对',true)),false);
    $('exitPair').onclick=close;$('retryPair').onclick=roles;break;
   default:{
    const pause=phase==='paused',lost=!connected&&(pause||delayed);
    const team=(i,status,ok)=>'<div class="'+(i?'sideB':'sideA')+(ok?' ready':'')+'"><b>'+names[i]+(i===role?' · 我':'')+'</b><small>'+status+'</small></div>';
    const mine=team(role,!assets.ready?assets.failed?'素材加载中断':'准备素材中':ready?'已准备':'等待准备',ready);
    const theirs=team(1-role,!connected?'等待连接':peerReady?'已准备':'等待准备',peerReady);
    panel(tag(connected?'已连接 · '+them:lost?'连接中断':'正在连接',!connected)+title(pause?'对战暂停':'双屏对战')+
     '<div class="matchTeams">'+(role?theirs:mine)+'<em>VS</em>'+(role?mine:theirs)+'</div>'+
     note(lost?'请让另一屏回到游戏。若浏览器已关闭，可重新配对。':pause?'两边确认后倒计时继续，保留当前比分。':'两边准备后同时开局，90 秒比总分。')+
     bar(btn('exitPair','返回首页'),lost?btn('retryPair','重新配对',true):btn('peerReady',!assets.ready?assets.failed?'重试加载':'素材加载中':ready?'已准备':pause?'准备继续':'准备好了',true))+
     (!pause?fallback():''),false);
    $('exitPair').onclick=close;
    if(lost)$('retryPair').onclick=roles;
    else{$('peerReady').disabled=!connected||ready||(!assets.ready&&!assets.failed);$('peerReady').onclick=confirmReady}
   }
  }
  if($('linkedFallback'))$('linkedFallback').onclick=same
 }
 function pump(){
  if(!phase)return;
  if(phase==='invite'&&now()-lastSeen>3400){reset(false);return}
  if(phase==='join'&&now()-started>5500){quitNotice();return}
  if(phase==='offer'&&now()-started>90000){roles();return}
  if(!lifecycle.available){suspend();return}
  if((phase==='play'||phase==='count')&&!fresh())pause();
  if(!fresh())ready=false;
  if(host&&fresh()&&ready&&remote.ready&&remote.rev===rev&&phase===remote.phase&&['ready','paused','result'].includes(phase))beginCount();
  if(phase==='count'&&now()>=plan.at)run();
  if(now()-lastSent>=(phase==='offer'?950:phase==='count'?160:300))sendState();
  display()
 }
 function suspend(){
  if(!phase)return;
  if(phase==='count'||phase==='play')pause();
  if(ready){ready=false;lastUI=''}
  if(peer&&phase!=='invite'&&now()-lastSent>220)sendState()
 }
 const api={get active(){return !!phase},get selfName(){return names[role]+' · 我'},get rivalName(){return names[1-role]},
  roles,receive,close,step,pause,finish,score,suspend,wake(){if(phase){sendState();pump()}},
  random:()=>roll(),rain(types){
   const r=(a,b)=>a+(b-a)*bonusRoll();
   return {k:types[Math.floor(bonusRoll()*types.length)],u:r(-.46,.46),origin:r(-.48,.48),height:r(.46,.725),duration:r(.57,.77),pace:r(.72,1.28)}
  }};
 return api
});
