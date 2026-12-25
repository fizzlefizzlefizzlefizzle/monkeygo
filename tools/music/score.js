// Everything here runs inside the game's page while the music is being recorded (see record.js). None of it ships in the game.
// It uses the game's own notes helpers: hz, bars, BEAT, SKIPFEEL, eighthAt, seeded, sfxNoise.
(()=>{
const BAR=()=>BEAT*4;
function gainAt(dest,points){const g=AC.createGain();g.gain.setValueAtTime(points[0][1],points[0][0]);for(const [t,v] of points.slice(1))g.gain.linearRampToValueAtTime(v,t);g.connect(dest);return g}
const panTo=(dest,p)=>{const n=AC.createStereoPanner();n.pan.value=p;n.connect(dest);return n};
const filt=(dest,type,f,q=.7)=>{const n=AC.createBiquadFilter();n.type=type;n.frequency.value=f;n.Q.value=q;n.connect(dest);return n};
function osc(dest,type,f,s,e,cents=0){const o=AC.createOscillator();o.type=type;o.frequency.setValueAtTime(f,s);o.detune.value=cents;o.connect(dest);o.start(s);o.stop(e);return o}
function noise(dest,s,e){const n=AC.createBufferSource();n.buffer=sfxNoise;n.loop=true;n.connect(dest);n.start(s,(s*.37)%.9);n.stop(e);return n}
function hall(out,secs,wet,low=220){ // a big soft room
 const sr=AC.sampleRate,n=sr*secs|0,b=AC.createBuffer(2,n,sr),R=seeded(77);for(let c=0;c<2;c++){const d=b.getChannelData(c);let s=0;for(let i=sr*.015|0;i<n;i++){s+=((R()*2-1)-s)*.4;d[i]=s*Math.pow(1-i/n,2.4)}}
 const c=AC.createConvolver(),g=AC.createGain(),h=filt(c,'highpass',low);c.buffer=b;g.gain.value=wet;c.connect(g);g.connect(out);return h}

// ---------- the prestige theme: MonkeyGo!'s opening tune gone grand, in A minor ----------
const MCH={Am:[45,[57,60,64,69]],F:[41,[57,60,65,69]],C:[48,[55,60,64,67]],G:[43,[55,59,62,67]],Dm:[50,[57,62,65,69]],E:[40,[56,59,64,68]],Em:[40,[55,59,64,67]]};
const HERO=bars('69 . 72 69 . 64 67 . | 69 . 72 . 77 . 76 . | 76 . 79 76 . 72 74 . | 71 72 74 . 76 . . . | 69 . 72 69 . 64 67 . | 69 . 77 . 76 74 . 72 | 74 . 72 74 . 77 76 74 | 76 . 71 . 76 . 80 .');
const RISE=bars('81 . . 79 . . 76 . | 77 . . 76 . . 72 . | 79 . . 76 . . 74 72 | 74 . . . 71 . 74 . | 81 . . 84 . . 83 81 | 81 . 77 . 81 . 84 . | 83 . . 81 . . 80 . | 80 . 83 . 88 . . .');
const CALL=bars('69 . . . 72 . 69 . | 64 . . . . . . . | 72 . . . 76 . 72 . | 67 . . . . . . . | 69 . . . 72 . 69 . | 77 . . . 76 . . . | 74 . . . 72 . 71 . | 71 . 74 . 76 . 80 .');
const MASTER_SONG=[
 {tune:CALL,ch:'Am Am C G Am F Dm E',on:'choir low toms'},
 {tune:HERO,ch:'Am F C G Am F Dm E',on:'brass drums strings low'},
 {tune:HERO,ch:'Am F C G Am F Dm E',on:'brass harmony drums strings low bells choir'},
 {tune:RISE,ch:'Am F C G Am F E E',on:'lead choir drums strings low'},
 {tune:CALL,ch:'Am F C G Am F Dm E',on:'marimba choir low bells'},
 {tune:HERO,ch:'Am F C G Am F Dm E',on:'brass harmony drums strings low bells choir big',up:2},
 {tune:RISE,ch:'Am F C G Am F E E',on:'lead harmony drums strings low bells choir big',up:2}];
function playMaster(k,t0,out){
 const P=MASTER_SONG[k],up=P.up||0,has=w=>P.on.split(' ').includes(w),wet=hall(out,2.1,.42),bus=(p,send=1)=>{const n=AC.createGain();const q=panTo(out,p);n.connect(q);const g=AC.createGain();g.gain.value=send;n.connect(g);g.connect(wet);return n};
 const B={low:bus(0,.1),str:bus(-.32,.6),choir:bus(.12,1),lead:bus(.08,.7),harm:bus(-.22,.7),bell:bus(.4,1),drum:bus(0,.35),hat:bus(.3,.2)};
 const drum=(s,f,v,len=.32)=>{const g=gainAt(B.drum,[[s,.0001],[s+.004,v],[s+len*.35,v*.35],[s+len,.0001]]),o=osc(g,'sine',f*2.6,s,s+len);o.frequency.exponentialRampToValueAtTime(f,s+.07);const n=gainAt(filt(B.drum,'lowpass',900),[[s,v*.5],[s+.05,0]]);noise(n,s,s+.06)};
 const snare=(s,v)=>{const g=gainAt(filt(B.drum,'bandpass',1900,.6),[[s,v],[s+.16,.0001]]);noise(g,s,s+.17);drum(s,150,v*.55,.14)};
 P.ch.split(' ').forEach((c,b)=>{const s=t0+b*BAR(),[root,ch]=MCH[c],R=root+up;
  if(has('choir')){ // an "ahh": several detuned voices through the shapes of a mouth
   const g=gainAt(B.choir,[[s,.0001],[s+.35,.05],[s+BAR()*.8,.042],[s+BAR()+.35,.0001]]);for(const [f,q,v] of [[720,5,1],[1150,7,.6],[2700,8,.22]]){const fg=AC.createGain();fg.gain.value=v;fg.connect(g);const F=filt(fg,'bandpass',f,q);for(const n of ch)for(const d of [-9,8])osc(F,'sawtooth',hz(n+up),s,s+BAR()+.4,d+(n%3))}}
  if(has('low')){const g=gainAt(filt(B.low,'lowpass',420),[[s,.0001],[s+.04,.2],[s+BAR()*.95,.13],[s+BAR(),.0001]]);osc(g,'sawtooth',hz(R),s,s+BAR(),-5);osc(g,'sawtooth',hz(R),s,s+BAR(),6);osc(g,'sine',hz(R-12>=28?R-12:R),s,s+BAR())}
  if(has('strings'))for(let i=0;i<8;i++){const a=s+eighthAt(i),n=[ch[0],ch[2],ch[1],ch[2],ch[3]||ch[0],ch[2],ch[1],ch[2]][i]+up,g=gainAt(filt(B.str,'lowpass',2100),[[a,.0001],[a+.012,i%4?.05:.075],[a+.15,.0001]]);for(const d of [-8,7])osc(g,'sawtooth',hz(n),a,a+.17,d)}
  for(let i=0;i<8;i++){const a=s+eighthAt(i),n=P.tune[b][i];
   if(n){let len=1;while(i+len<8&&!P.tune[b][i+len])len++;const e=a+Math.min(1.5,Math.max(.24,(len*.5)*BEAT*.95)),f=hz(n+up);
    if(has('brass')||has('lead')){const F=filt(B.lead,'lowpass',900,1);F.frequency.setValueAtTime(700,a);F.frequency.linearRampToValueAtTime(2900,a+.06);F.frequency.linearRampToValueAtTime(1500,e);const g=gainAt(F,[[a,.0001],[a+.025,.115],[e-.04,.085],[e+.05,.0001]]);for(const d of [-10,0,9])osc(g,'sawtooth',f,a,e+.06,d);osc(g,'square',f/2,a,e+.06)
     if(has('lead')){const g2=gainAt(B.lead,[[a,.0001],[a+.03,.06],[e+.08,.0001]]),o=osc(g2,'triangle',f*2,a,e+.09),v=AC.createGain();v.gain.value=f*.012;osc(v,'sine',5.6,a+.12,e+.09).connect(v);v.connect(o.frequency)}}
    if(has('harmony')){const h=under(n,ch),g=gainAt(filt(B.harm,'lowpass',1500),[[a,.0001],[a+.03,.06],[e,.0001]]);for(const d of [-7,7])osc(g,'sawtooth',hz(h+up),a,e+.02,d)}
    if(has('choir')&&P.tune===CALL&&!has('marimba')){const F=filt(B.lead,'lowpass',1300),g=gainAt(F,[[a,.0001],[a+.05,.13],[e,.0001]]);for(const d of [-8,8])osc(g,'sawtooth',f/2,a,e+.02,d);osc(g,'triangle',f,a,e+.02)}
    if(has('marimba')){const g=gainAt(B.lead,[[a,.0001],[a+.004,.24],[a+.42,.0001]]);osc(g,'sine',f,a,a+.44);const g2=gainAt(B.lead,[[a,.06],[a+.06,.0001]]);osc(g2,'sine',f*4,a,a+.07)}}
   if(has('bells')&&(i===0||i===4||i===3&&b%2)){const f=hz([ch[2],ch[1],ch[0]][(i+b)%3]+24+up),g=gainAt(B.bell,[[a,.0001],[a+.003,.035],[a+.9,.0001]]);osc(g,'sine',f,a,a+.92);const g2=gainAt(B.bell,[[a,.014],[a+.35,.0001]]);osc(g2,'sine',f*2.76,a,a+.36)}
   if(has('drums')){if(i===0||i===4||i===3&&b%2)drum(a,54,.62,.3);if(i===2||i===6)snare(a,.32);const h=gainAt(filt(B.hat,'highpass',7600),[[a,i&1?.07:.035],[a+.05,.0001]]);noise(h,a,a+.06);
    if(has('big')&&(i===5||i===7))drum(a,82,.34,.26);if(b===7&&i>=4)drum(a,[120,104,88,74][i-4],.5,.3)}
   if(has('toms')&&(i===0||i===3||b===7&&i>3))drum(a,i===0?52:70,i===0?.7:.42,.5);
   if(has('marimba')&&i===0)drum(a,50,.42,.5)}
  if(b===0&&(has('drums'))){const g=gainAt(filt(B.hat,'highpass',4200),[[s,.2],[s+1.6,.0001]]);noise(g,s,s+1.6)}
  if(b===7){const a=s+BAR()*.5,g=gainAt(filt(B.hat,'highpass',3000),[[a,.0001],[s+BAR(),.1],[s+BAR()+.02,.0001]]);noise(g,a,s+BAR()+.03)}
 });
}

// ---------- quiet sounds for each kind of world. They loop under the song, so they stay off the beat's toes ----------
// Pitched ones only use D, E, G, A and B, which sit well in the song's home key and in its lifted one.
const MOODS={
 jungle(o,T,r){for(let i=0;i<13;i++){const s=r()*T,f=1900+r()*1900,n=2+(r()*4|0),p=panTo(o,r()*1.6-.8);for(let k=0;k<n;k++){const a=s+k*(.09+r()*.05),g=gainAt(p,[[a,0],[a+.015,.05+r()*.04],[a+.07,0]]),q=osc(g,'sine',f*(1+r()*.15),a,a+.08);q.frequency.linearRampToValueAtTime(f*(.8+r()*.5),a+.07)}}
  for(let s=0;s<T;s+=.42+r()*.5){const p=panTo(o,.6);for(let k=0;k<4;k++){const a=s+k*.028,g=gainAt(p,[[a,0],[a+.006,.012],[a+.02,0]]);osc(g,'sine',4700,a,a+.022)}}wind(o,T,r,600,.03)},
 garden(o,T,r){const S=[74,76,79,81,83,86];for(let i=0;i<14;i++){const s=(i+r()*.6)/14*T;pluckString(o,s,hz(S[r()*S.length|0]),.075,r()*1.2-.6)}wind(o,T,r,700,.035)},
 spooky(o,T,r){drone(o,T,[38,50],.05,300);for(let i=0;i<5;i++){const s=(i+r()*.5)/5*T,f=hz([74,76,79,71][r()*4|0]),g=gainAt(panTo(o,r()-.5),[[s,0],[s+.6,.045],[s+1.9,0]]),q=osc(g,'sine',f,s,s+2);q.frequency.linearRampToValueAtTime(f*.94,s+1.9);const v=AC.createGain();v.gain.value=f*.02;osc(v,'sine',5,s,s+2).connect(v);v.connect(q.frequency)}
  for(let i=0;i<4;i++){const s=(i+.4+r()*.4)/4*T;for(const d of [0,.35]){const g=gainAt(filt(panTo(o,.5),'lowpass',700),[[s+d,0],[s+d+.06,.07],[s+d+.26,0]]);osc(g,'triangle',330-d*60,s+d,s+d+.28)}}wind(o,T,r,350,.05)},
 cave(o,T,r){const w=hall(o,2.6,.8,300);drone(o,T,[43],.035,240);for(let i=0;i<17;i++){const s=r()*T,f=900+r()*1500,g=gainAt(w,[[s,0],[s+.004,.12],[s+.09,0]]),q=osc(g,'sine',f,s,s+.1);q.frequency.exponentialRampToValueAtTime(f*1.7,s+.08)}
  for(let i=0;i<8;i++){const s=(i+r()*.6)/8*T;bellTone(w,s,hz([86,88,91,93,95][r()*5|0]),.05,1.6)}},
 water(o,T,r){drone(o,T,[43,50],.04,400);wind(o,T,r,480,.075);for(let i=0;i<34;i++){const s=r()*T,f=260+r()*620,p=panTo(o,r()*1.6-.8),n=1+(r()*4|0);for(let k=0;k<n;k++){const a=s+k*.075,g=gainAt(p,[[a,0],[a+.012,.07],[a+.07,0]]),q=osc(g,'sine',f*(1+k*.12),a,a+.08);q.frequency.exponentialRampToValueAtTime(f*(1.9+k*.2),a+.07)}}},
 ice(o,T,r){const w=hall(o,2.4,.8,500);wind(o,T,r,1500,.05);for(let i=0;i<20;i++){const s=r()*T;bellTone(w,s,hz([86,88,91,93,95,98][r()*6|0]),.04,1.2)}},
 fire(o,T,r){drone(o,T,[31,38],.13,170);drone(o,T,[43,50],.06,420);wind(o,T,r,130,.3);for(let i=0;i<5;i++){const s=(i+r()*.5)/5*T,g=gainAt(o,[[s,.0001],[s+.05,.26],[s+1.3,.0001]]),q=osc(g,'sine',62,s,s+1.4);q.frequency.exponentialRampToValueAtTime(30,s+1.2)}
  for(let i=0;i<8;i++){const s=(i+r()*.7)/8*T,f=80+r()*50,g=gainAt(filt(panTo(o,r()-.5),'lowpass',600),[[s,0],[s+.03,.16],[s+.13,0]]),q=osc(g,'triangle',f,s,s+.15);q.frequency.exponentialRampToValueAtTime(f*2.1,s+.12)}
  for(let i=0;i<70;i++){const s=r()*T,g=gainAt(filt(panTo(o,r()*1.4-.7),'highpass',2500),[[s,.05*r()],[s+.012,0]]);noise(g,s,s+.014)}},
 space(o,T,r){const w=hall(o,2.8,.7,200);drone(w,T,[50,57],.045,700);for(let i=0;i<20;i++){const s=r()*T,f=hz([74,76,79,81,83,86,88][r()*7|0]),p=panTo(w,r()*1.6-.8);for(let k=0;k<3;k++){const a=s+k*.17,g=gainAt(p,[[a,0],[a+.01,.07/(k+1)],[a+.12,0]]),q=osc(g,'sine',f*.7,a,a+.13);q.frequency.exponentialRampToValueAtTime(f*1.35,a+.1)}}
  for(let i=0;i<3;i++){const s=(i+r()*.4)/3*T,g=gainAt(w,[[s,0],[s+1,.03],[s+2.2,0]]),q=osc(g,'triangle',hz(62),s,s+2.3);q.frequency.exponentialRampToValueAtTime(hz(86),s+2.2)}},
 machine(o,T,r){drone(o,T,[38],.05,260);const n=64;for(let i=0;i<n;i++){const s=i*T/n,g=gainAt(filt(panTo(o,i%2?.5:-.5),'bandpass',i%4===0?1500:2600,4),[[s,i%4===0?.2:.1],[s+.03,0]]);noise(g,s,s+.035)}
  for(let i=0;i<4;i++){const s=(i+.75)/4*T,g=gainAt(filt(o,'highpass',2800),[[s,0],[s+.05,.05],[s+.4,0]]);noise(g,s,s+.42)}for(let i=0;i<8;i++){const s=(i+.5)*T/8;bellTone(o,s,hz(i%2?67:62),.03,.3)}},
 desert(o,T,r){wind(o,T,r,420,.085);drone(o,T,[38,45],.045,350);for(let i=0;i<20;i++){const s=i*T/20+r()*.05,g=gainAt(filt(panTo(o,.45),'bandpass',5200,2),[[s,0],[s+.04,.05],[s+.1,0]]);if(i%5<3)noise(g,s,s+.11)}
  const S=[74,76,79,76,74,71,74,69];let s=T*.12;for(let i=0;i<8;i++){const d=.28+r()*.5,g=gainAt(filt(panTo(o,-.35),'lowpass',1700),[[s,0],[s+.08,.05],[s+d,.03],[s+d+.2,0]]);osc(g,'triangle',hz(S[i]),s,s+d+.22);s+=d+(i===3?T*.25:.12)}},
 sky(o,T,r){const w=hall(o,2.6,.6,300);wind(o,T,r,850,.075);for(const [k,ch] of [[0,[67,74,79]],[.5,[69,74,76]]]){const s=k*T,g=gainAt(filt(w,'lowpass',1500),[[s,0],[s+T*.2,.035],[s+T*.5,0]]);for(const n of ch)for(const d of [-8,8])osc(g,'triangle',hz(n),s,s+T*.5,d)}
  for(let i=0;i<9;i++)bellTone(w,(i+r()*.6)/9*T,hz([83,86,88,91][r()*4|0]),.03,1.2)},
 toy(o,T,r){const S=[83,86,88,91,88,86,83,81,83,86,91,93,91,88,86,79];for(let i=0;i<32;i++){if(r()<.3)continue;const s=(i>>1)*T/16+(i&1?T/32*1.333:0);bellTone(panTo(o,.35),s,hz(S[i%16]),.045,.55)}for(let i=0;i<4;i++){const s=(i+r()*.6)/4*T,g=gainAt(panTo(o,-.5),[[s,0],[s+.02,.06],[s+.3,0]]),q=osc(g,'sine',500,s,s+.32);q.frequency.exponentialRampToValueAtTime(1400,s+.28)}}};
function wind(o,T,r,f,v){const F=filt(o,'bandpass',f,.9),g=AC.createGain();g.connect(F);noise(g,0,T);g.gain.setValueAtTime(v*.5,0);const n=6;for(let i=1;i<=n;i++){const s=i*T/n,k=i===n?.5:.25+r()*.75;g.gain.linearRampToValueAtTime(v*k,s);F.frequency.linearRampToValueAtTime(i===n?f:f*(.7+r()*.8),s)}}
function drone(o,T,list,v,cut){const F=filt(o,'lowpass',cut),g=gainAt(F,[[0,v*.6],[T*.3,v],[T*.65,v*.5],[T,v*.6]]);for(const n of list)for(const d of [-6,6])osc(g,'sawtooth',hz(n),0,T,d)}
function bellTone(o,s,f,v,len){const g=gainAt(o,[[s,0],[s+.004,v],[s+len*.3,v*.35],[s+len,0]]);osc(g,'sine',f,s,s+len+.02);const h=gainAt(o,[[s,v*.35],[s+len*.3,0]]);osc(h,'sine',f*2.76,s,s+len*.3)}
function pluckString(o,s,f,v,p){const P=panTo(o,p),F=filt(P,'lowpass',3200);const g=gainAt(F,[[s,0],[s+.003,v],[s+.12,v*.4],[s+.9,0]]),q=osc(g,'sawtooth',f*1.02,s,s+.92);q.frequency.exponentialRampToValueAtTime(f,s+.05);osc(g,'triangle',f*2,s,s+.92)}
Object.assign(window,{MASTER_SONG,playMaster,WORLDS:MOODS});
})();
