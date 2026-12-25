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

// ---------- one theme for every world, in the order of ZONES. They loop under the song in time with it ----------
// Each has its own little tune on its own instrument, answering in every second bar, over sounds from that place.
// Tunes only use D, E, G, A and B, which sit well in the song's home key and in its lifted one: digits 0 to 9 climb that scale from the world's base note.
const SCALE=[0,2,5,7,9,12,14,17,19,21];
const W=(name,inst,base,tune,...layers)=>({name,inst,base,tune:tune.split(' '),layers});
const LANDS=[
 W('Sunny Jungle','kalimba',62,'0.24.2.. 4.2.0... 0.24.5.4 2.0.....',['birds',12],['crickets']),
 W('Bamboo Grove','flute',74,'4..3..2. 0....... 2..3..4. 3.......',['knock',14,620],['wind',700,.03]),
 W('Sunset Cliffs','guitar',62,'0.2.4.5. 7...5... 4.2.4... 2.......',['waves',3,700],['drone',[50,57],.03,500]),
 W('Rooftop City','sax',62,'..45.42. 0....... ..45.75. 4.......',['hum'],['horns',3]),
 W('Haunted Woods','theremin',74,'4...3... 2...0... 1...2... 0.......',['owl',4],['wind',350,.05],['drone',[38,50],.04,300]),
 W('Spider Cave','pizz',50,'0.1.0.1. 2...1... 0.1.2.4. 1...0...',['skitter',9],['drips',7],['drone',[38],.05,220]),
 W('Crystal Caverns','glass',74,'0.2.4.7. ........ 7.4.2.4. ........',['shimmer',12],['drips',8]),
 W('Dino Valley','tuba',38,'0..0.2.. 3...2... 0..0.4.. 2...0...',['roar',2],['stomp',8],['birds',4]),
 W('Misty Falls','harp',62,'02468... ........ 86420... ........',['falls',.08],['birds',3]),
 W('Coral Reef','steelpan',62,'0.2.4.24 5...4... 2.4.5.42 0.......',['bubbles',26],['waves',2,480]),
 W('Cherry Blossom','koto',74,'4.3.1.0. 1....... 4.5.4.3. 1.......',['shimmer',5],['wind',900,.03]),
 W('Dojo Gardens','koto',50,'0...0.2. 3...1... 0...0.4. 3.......',['gong',1],['knock',8,420],['crickets']),
 W('Cactus Canyon','guitar',50,'0.24..2. 0....... 0.24..5. 4.......',['rattle',5],['wind',420,.06]),
 W('Wild West','whistle',74,'0204.... 2....... 0204.... 5...4...',['clop',1],['wind',420,.04]),
 W('Frozen Peaks','glass',86,'4...2... 0....... 3...1... 0.......',['wind',1500,.08],['shimmer',5]),
 W('Storm Ridge','horn',50,'0...4... 3....... 0...5... 4.......',['thunder',3],['falls',.05],['wind',500,.06]),
 W('Volcano Wilds','tuba',26,'0...1... 0....... 0...2... 1...0...',['rumble',.12],['lava',9],['crackle',60]),
 W('Robot Factory','square',50,'0.0.4.0. 2.2.0... 0.0.4.0. 5.4.2...',['machine',64],['steam',4]),
 W('Moonlit Canopy','flute',62,'2...4... 3...2... 0...2... 1.......',['crickets'],['owl',2],['frogs',4]),
 W('Neon Arcade','square',74,'02470247 5.4.2... 02470247 8.7.4...',['blips',12],['ticks',64,6000]),
 W('Lost Temple','pan',62,'0..2..3. 4...3... 0..2..1. 0.......',['drums',1],['drips',6],['drone',[43,50],.04,300]),
 W('Pyramid Sands','reed',62,'4.5434.3 1....... 3.4313.1 0.......',['wind',380,.07],['drums',2],['drone',[38,45],.04,350]),
 W('Pirate Cove','accordion',62,'0.0.2.4. 4.2.0... 2.2.3.5. 4.......',['waves',4,600],['gulls',4],['creak',4]),
 W('Murky Swamp','pizz',38,'0..1..0. ........ 0..2..1. 0.......',['frogs',12],['bubbles',10],['crickets']),
 W('Mushroom Hollow','marimba',50,'0..4..0. 5...4... 0..4..7. 5.......',['boing',7],['drips',5]),
 W('Candy Land','musicbox',74,'4.2.4.2. 5.4.2... 4.2.4.7. 5.......',['pops',14],['shimmer',5]),
 W('Autumn Woods','clarinet',50,'4...2.1. 0....... 2...4.3. 2.......',['leaves',12],['wind',800,.05]),
 W('Cloud Kingdom','harp',74,'0.2.4... 7....... 5.4.2... 0.......',['wind',900,.06],['pad',[67,74,79],.03]),
 W('Aurora Pines','choir',62,'0....... 4....... 3....... 2.......',['shimmer',9],['wind',1200,.05]),
 W('Starlight Galaxy','sine',74,'0247.... 7420.... 0258.... 8520....',['bubbles2',14],['drone',[50,57],.04,700]),
 W('Moon Base','sine',62,'4....... 2....... 4...5... 2.......',['radio',6],['drone',[38,50],.05,350],['breath',3]),
 W('Alien Garden','theremin',62,'0.7.0.5. ........ 0.8.0.4. ........',['ufo',5],['bubbles2',8]),
 W('Toy Town','toypiano',74,'0.2.4.4. 3.1.0... 0.2.4.4. 5.3.4...',['march',1],['pops',4]),
 W('Carnival Night','organ',62,'4.0.0.5. 0.0.4... 4.0.0.7. 5.4.....',['oompah',1],['pops',6]),
 W('Clockwork Tower','bell',62,'4...2... 3...0... 0...3... 4...2...',['ticks',32,2400],['ticks',16,1300],['creak',2]),
 W('Grand Library','harpsi',62,'0123.... 2....... 4321.... 0.......',['pages',7],['ticks',16,1800]),
 W('Paper Skies','kalimba',74,'4..2..4. 5....... 7..5..4. 2.......',['pages',12],['wind',1000,.05]),
 W('Windmill Fields','accordion',62,'4...5.4. 2....... 3...4.3. 1.......',['creak',8],['wind',650,.06],['birds',4]),
 W('Honey Hive','clarinet',62,'0.1.0.1. 2...1... 0.1.2.3. 4.......',['bees',5],['drone',[50],.03,500]),
 W('Rice Terraces','flute',74,'0...1.3. 4....... 3...1.0. 1.......',['falls',.03],['frogs',5],['knock',5,520]),
 W('Geyser Springs','marimba',50,'0.2.0.4. ........ 0.2.0.5. ........',['steam',6],['bubbles',22],['rumble',.05]),
 W('Sunken City','choir',50,'0...2... 1....... 0...3... 2.......',['whale',3],['bubbles',12],['drone',[38,45],.05,300]),
 W('Iceberg Bay','bell',74,'0...4... ........ 2...5... ........',['waves',3,900],['crack',5],['gulls',2]),
 W('Viking Fjord','horn',50,'0..0.2.. 4....... 0..0.3.. 2...0...',['drums',3],['waves',2,500]),
 W('Dragon Castle','brass',38,'0.0.2... 3...2... 0.0.4... 3...1...',['roar',3],['crackle',50],['drums',4],['rumble',.05]),
 W('Old Goldmine','banjo',62,'0.2.4.2. 5.4.2... 0.2.4.2. 1.0.....',['pick',8],['drips',5]),
 W('Glass Desert','glass',62,'0..3..4. ........ 8..5..4. ........',['wind',1100,.05],['shimmer',8],['drone',[45,52],.03,400]),
 W('Skyship Harbor','brass',62,'0.2.4... 5...4... 0.2.7... 5.......',['wind',800,.05],['hum'],['shipbell',2]),
 W('Rainbow Road','square',62,'01234567 8....... 87654321 0.......',['shimmer',14],['drone',[50,57],.02,900]),
 W('Banana Planet','marimba',62,'0.0.4.2. 5...4... 0.0.7.5. 4.2.0...',['monkeys',6],['birds',5],['drums',1])];

const note=(o,wave,f,s,len,v,{a=.01,cut=0,det=[0],vib=0,hold=0,slide=0}={})=>{
 const to=cut?filt(o,'lowpass',cut):o,g=gainAt(to,hold?[[s,0],[s+a,v],[s+len*.8,v*.8],[s+len+.12,0]]:[[s,0],[s+a,v],[s+a+len*.3,v*.35],[s+len,0]]),e=s+len+.14;
 for(const d of det){const q=osc(g,wave,f,s,e,d);if(slide){q.frequency.setValueAtTime(f*slide,s);q.frequency.exponentialRampToValueAtTime(f,s+.09)}if(vib){const u=AC.createGain();u.gain.value=f*vib;osc(u,'sine',5.3,s,e).connect(u);u.connect(q.frequency)}}};
// o: where to play, f: pitch, s: when, len: how long the note lasts in the tune
const INST={
 kalimba:(o,f,s)=>{note(o,'sine',f,s,.7,.2,{a:.003});note(o,'sine',f*5.4,s,.09,.04,{a:.002})},
 marimba:(o,f,s)=>{note(o,'sine',f*2,s,.45,.2,{a:.003});note(o,'sine',f*8,s,.06,.05,{a:.002})},
 flute:(o,f,s,l)=>{note(o,'sine',f,s,l,.13,{a:.06,hold:1,vib:.007});note(o,'triangle',f*2,s,l,.02,{a:.06,hold:1});noise(gainAt(filt(o,'bandpass',f*2,3),[[s,.05],[s+.12,.012],[s+l,0]]),s,s+l)},
 pan:(o,f,s,l)=>{note(o,'triangle',f,s,l,.13,{a:.04,hold:1});noise(gainAt(filt(o,'bandpass',f,5),[[s,.3],[s+.1,.1],[s+l,0]]),s,s+l)},
 guitar:(o,f,s)=>{note(o,'sawtooth',f,s,1.1,.12,{a:.003,cut:1500});note(o,'triangle',f,s,1.3,.1,{a:.003})},
 banjo:(o,f,s)=>{note(o,'sawtooth',f,s,.35,.13,{a:.002,cut:4200});note(o,'square',f*2,s,.12,.03,{a:.002})},
 koto:(o,f,s)=>{note(o,'sawtooth',f,s,.9,.1,{a:.002,cut:3000,slide:1.03});note(o,'triangle',f*2,s,.7,.05,{a:.002})},
 harpsi:(o,f,s)=>{note(o,'sawtooth',f,s,.6,.09,{a:.002,cut:6000});note(o,'sawtooth',f*2,s,.4,.04,{a:.002,cut:7000})},
 harp:(o,f,s)=>{note(o,'triangle',f,s,1.5,.15,{a:.004});note(o,'sine',f*2,s,.8,.05,{a:.004})},
 pizz:(o,f,s)=>note(o,'sawtooth',f*2,s,.22,.2,{a:.004,cut:900,det:[-6,6]}),
 sax:(o,f,s,l)=>note(o,'sawtooth',f,s,l,.12,{a:.04,cut:1500,hold:1,vib:.008,slide:.94}),
 clarinet:(o,f,s,l)=>note(o,'square',f,s,l,.09,{a:.04,cut:1300,hold:1,vib:.004}),
 reed:(o,f,s,l)=>note(o,'sawtooth',f,s,l,.08,{a:.03,cut:2300,hold:1,vib:.012,slide:.95}),
 whistle:(o,f,s,l)=>note(o,'sine',f*2,s,l,.12,{a:.05,hold:1,vib:.01,slide:.9}),
 theremin:(o,f,s,l)=>note(o,'sine',f,s,l+.15,.13,{a:.15,hold:1,vib:.022,slide:.8}),
 sine:(o,f,s,l)=>{note(o,'sine',f,s,l+.5,.13,{a:.02});note(o,'sine',f*2,s+.18,.5,.04)},
 glass:(o,f,s)=>{bellTone(o,s,f,.12,2);bellTone(o,s+.25,f*2,.03,1.2)},
 bell:(o,f,s)=>{bellTone(o,s,f,.13,2.4);note(o,'sine',f/2,s,2,.07)},
 musicbox:(o,f,s)=>{bellTone(o,s,f*2,.12,.9)},
 toypiano:(o,f,s)=>{note(o,'triangle',f,s,.35,.15,{a:.002});note(o,'sine',f*3.9,s,.12,.05,{a:.002})},
 steelpan:(o,f,s)=>{note(o,'sine',f,s,.8,.15,{a:.005});note(o,'sine',f*2.01,s,.6,.09,{a:.012});note(o,'sine',f*3.02,s,.25,.03)},
 square:(o,f,s)=>note(o,'square',f,s,.2,.075,{a:.003,cut:3600}),
 organ:(o,f,s,l)=>{for(const [k,v] of [[1,.07],[2,.05],[4,.03]])note(o,'square',f*k,s,Math.min(l,.35),v,{a:.01,cut:3800,hold:1,vib:.004})},
 accordion:(o,f,s,l)=>note(o,'sawtooth',f,s,l,.05,{a:.04,cut:2400,hold:1,det:[-14,0,14]}),
 horn:(o,f,s,l)=>note(o,'sawtooth',f,s,l,.12,{a:.09,cut:750,hold:1,det:[-5,5]}),
 brass:(o,f,s,l)=>note(o,'sawtooth',f,s,l,.08,{a:.04,cut:1500,hold:1,det:[-8,8]}),
 tuba:(o,f,s,l)=>{note(o,'sawtooth',f*2,s,l,.13,{a:.04,cut:520,hold:1,det:[-5,5]});note(o,'sine',f,s,l,.14,{a:.04,hold:1})},
 choir:(o,f,s,l)=>{for(const [k,v] of [[720,.35],[1150,.22]])note(filt(o,'bandpass',k,4),'sawtooth',f,s,l+.4,v,{a:.3,hold:1,det:[-9,0,8]})}};
const chirp=(o,s,f,to,len,v,wave='sine')=>{const g=gainAt(o,[[s,0],[s+Math.min(.02,len*.2),v],[s+len,0]]),q=osc(g,wave,f,s,s+len+.01);q.frequency.exponentialRampToValueAtTime(to,s+len)};
const puff=(o,s,kind,f,q,len,v,a=.004)=>noise(gainAt(filt(o,kind,f,q),[[s,0],[s+a,v],[s+len,0]]),s,s+len+.01);
const spread=(T,r,n,fn,jit=.7)=>{for(let i=0;i<n;i++)fn((i+r()*jit)/n*T,i)};
const beatAt=(bar,i)=>bar*BAR()+eighthAt(i);
const beats=(pattern,fn)=>{for(let b=0;b<8;b++)pattern.forEach((k,i)=>{if(k)fn(beatAt(b,i),k,b)})};
const thud=(o,s,f,v,len=.25)=>chirp(o,s,f*2.2,f,len,v);
const LAYER={
 wind:(o,T,r,f,v)=>wind(o,T,r,f,v),drone:(o,T,r,list,v,cut)=>drone(o,T,list,v,cut),
 birds:(o,T,r,n)=>spread(T,r,n,s=>{const f=1900+r()*1900,p=panTo(o,r()*1.6-.8);for(let k=0;k<2+(r()*4|0);k++)chirp(p,s+k*.11,f*(1+r()*.2),f*(.8+r()*.5),.07,.05)}),
 crickets:(o,T,r)=>spread(T,r,24,s=>{const p=panTo(o,.6);for(let k=0;k<4;k++)chirp(p,s+k*.028,4700,4650,.02,.014)}),
 knock:(o,T,r,n,f)=>spread(T,r,n,s=>{const g=f*(1+r()*.4);chirp(panTo(o,r()-.5),s,g*1.1,g,.09,.12);puff(o,s,'bandpass',g*2,6,.04,.15)}),
 waves:(o,T,r,n,f)=>spread(T,r,n,s=>{const l=T/n*1.05;puff(panTo(o,r()*.8-.4),s,'lowpass',f,.5,l,.13,l*.45)},.2),
 falls:(o,T,r,v)=>{const g=AC.createGain();g.gain.value=v;g.connect(filt(o,'lowpass',2600,.4));noise(g,0,T)},
 hum:(o,T,r)=>{drone(o,T,[38,45],.035,260);spread(T,r,3,s=>puff(panTo(o,r()*1.2-.6),s,'bandpass',420,1,2.6,.08,1.2))},
 horns:(o,T,r,n)=>spread(T,r,n,s=>{for(const d of [0,.24])for(const f of [392,494])note(panTo(o,.6),'square',f,s+d,.12,.014,{cut:900,hold:1})}),
 owl:(o,T,r,n)=>spread(T,r,n,s=>{const p=panTo(o,r()*1.2-.6);for(const [d,l] of [[0,.2],[.35,.13],[.52,.36]])note(p,'triangle',370,s+d,l,.07,{a:.05,cut:700,hold:1})}),
 skitter:(o,T,r,n)=>spread(T,r,n,s=>{const a=r()*1.6-.8,p=panTo(o,a);for(let k=0;k<9;k++)puff(p,s+k*.042,'bandpass',3200+k*150,6,.02,.13)}),
 drips:(o,T,r,n)=>spread(T,r,n,s=>{const f=900+r()*1300;chirp(o,s,f,f*1.7,.08,.12)}),
 shimmer:(o,T,r,n)=>spread(T,r,n,s=>bellTone(panTo(o,r()*1.4-.7),s,hz([86,88,91,93,95,98][r()*6|0]),.03,1.3)),
 roar:(o,T,r,n)=>spread(T,r,n,s=>{const F=filt(o,'lowpass',620,2),g=gainAt(F,[[s,0],[s+.25,.17],[s+1,.1],[s+1.5,0]]);for(const f of [92,97,139]){const q=osc(g,'sawtooth',f*1.3,s,s+1.52);q.frequency.exponentialRampToValueAtTime(f*.6,s+1.5)}noise(gainAt(F,[[s,0],[s+.3,.2],[s+1.4,0]]),s,s+1.5)}),
 stomp:(o,T,r)=>beats([1,0,0,0,1,0,0,0],s=>thud(o,s,46,.24,.3)),
 bubbles:(o,T,r,n)=>spread(T,r,n,s=>{const f=260+r()*620,p=panTo(o,r()*1.6-.8);for(let k=0;k<1+(r()*4|0);k++)chirp(p,s+k*.075,f*(1+k*.12),f*(1.9+k*.2),.07,.07)}),
 bubbles2:(o,T,r,n)=>spread(T,r,n,s=>{const f=hz([74,76,79,81,83,86][r()*6|0]),p=panTo(o,r()*1.6-.8);for(let k=0;k<3;k++)chirp(p,s+k*.17,f*.7,f*1.35,.11,.06/(k+1))}),
 gong:(o,T,r)=>{for(const [k,v] of [[1,.14],[1.48,.06],[2.13,.05],[2.9,.03]])note(o,'sine',98*k,.02,5,v,{a:.02})},
 rattle:(o,T,r,n)=>spread(T,r,n,s=>{for(let k=0;k<14;k++)puff(panTo(o,.5),s+k*.045,'highpass',5200,1,.03,.05*Math.sin((k+1)/15*3.1))}),
 clop:(o)=>beats([1,0,1,1,1,0,1,1],(s,k,b)=>{chirp(panTo(o,-.3),s,820,640,.05,.1);puff(o,s,'bandpass',1500,5,.03,.12)}),
 thunder:(o,T,r,n)=>spread(T,r,n,s=>{puff(o,s,'lowpass',240,.6,2.6,.55,.12);puff(o,s,'lowpass',900,.6,.4,.1,.02)}),
 rumble:(o,T,r,v)=>{drone(o,T,[31,38],v,170);wind(o,T,r,130,v*2)},
 lava:(o,T,r,n)=>spread(T,r,n,s=>{const f=80+r()*60;chirp(filt(panTo(o,r()-.5),'lowpass',700),s,f,f*2.2,.14,.2,'triangle')}),
 crackle:(o,T,r,n)=>spread(T,r,n,s=>puff(panTo(o,r()*1.4-.7),s,'highpass',2500,1,.014,.07*r(),.001),1),
 machine:(o)=>beats([1,2,2,2,1,2,2,2],(s,k)=>{puff(panTo(o,k===1?.4:-.4),s,'bandpass',k===1?1300:2600,5,.05,k===1?.3:.12);if(k===1)thud(o,s,60,.14,.12)}),
 steam:(o,T,r,n)=>spread(T,r,n,s=>puff(panTo(o,r()-.5),s,'highpass',2600,.6,.7,.055,.06)),
 frogs:(o,T,r,n)=>spread(T,r,n,s=>{const f=130+r()*110,p=filt(panTo(o,r()*1.6-.8),'bandpass',620,2);for(let k=0;k<5;k++)chirp(p,s+k*.045,f,f*1.15,.035,.3,'sawtooth')}),
 blips:(o,T,r,n)=>spread(T,r,n,s=>{const f=hz([74,79,83,86][r()*4|0]);for(let k=0;k<3;k++)chirp(filt(panTo(o,r()-.5),'lowpass',4000),s+k*.06,f*(1+k*.33),f*(1+k*.33),.05,.03,'square')}),
 ticks:(o,T,r,n,f)=>{for(let i=0;i<n;i++)puff(panTo(o,i&1?.4:-.4),i*T/n,'bandpass',i&1?f*.8:f,7,.03,.22,.001)},
 drums:(o,T,r,kind)=>beats([[1,0,0,2,0,0,2,0],[1,0,2,0,1,2,0,2],[1,0,0,1,1,0,0,0],[1,1,0,1,1,0,1,0]][kind-1],(s,k)=>thud(panTo(o,k===1?0:.35),s,[[82,150],[90,210],[52,52],[48,48]][kind-1][k-1],k===1?.16:.09,.2)),
 gulls:(o,T,r,n)=>spread(T,r,n,s=>{const p=filt(panTo(o,r()*1.6-.8),'bandpass',1800,1);for(let k=0;k<3;k++)chirp(p,s+k*.26,1500,1000,.2,.05,'sawtooth')}),
 creak:(o,T,r,n)=>spread(T,r,n,s=>{const f=150+r()*50,F=filt(panTo(o,r()-.5),'bandpass',900,5);for(let k=0;k<16;k++)puff(F,s+k*(.045-k*.0012),'bandpass',f*4+k*25,8,.03,.7,.002)}),
 boing:(o,T,r,n)=>spread(T,r,n,s=>{const g=gainAt(panTo(o,r()-.5),[[s,0],[s+.01,.1],[s+.45,0]]),q=osc(g,'triangle',180,s,s+.46);for(let k=1;k<9;k++)q.frequency.linearRampToValueAtTime(k&1?330-k*12:200,s+k*.05)}),
 pops:(o,T,r,n)=>spread(T,r,n,s=>chirp(panTo(o,r()*1.4-.7),s,420+r()*200,1300,.05,.1)),
 leaves:(o,T,r,n)=>spread(T,r,n,s=>{const p=panTo(o,r()*1.4-.7);for(let k=0;k<6;k++)puff(p,s+k*.05+r()*.03,'highpass',3000,1,.06,.06*r())}),
 pad:(o,T,r,list,v)=>{const g=gainAt(filt(o,'lowpass',1500),[[0,v*.4],[T*.25,v],[T*.5,v*.4],[T*.75,v],[T,v*.4]]);for(const n of list)for(const d of [-8,8])osc(g,'triangle',hz(n),0,T,d)},
 radio:(o,T,r,n)=>spread(T,r,n,s=>{const F=filt(panTo(o,.4),'bandpass',1700,2);puff(F,s,'bandpass',1700,1,.35,.3);chirp(F,s+.36,1980,1980,.1,.12)}),
 breath:(o,T,r,n)=>spread(T,r,n,s=>{puff(o,s,'bandpass',900,1.2,1.1,.1,.6);puff(o,s+1.5,'bandpass',600,1.2,1.3,.1,.3)},.2),
 ufo:(o,T,r,n)=>spread(T,r,n,s=>{const g=gainAt(panTo(o,r()*1.4-.7),[[s,0],[s+.3,.045],[s+1.3,0]]),q=osc(g,'sine',700,s,s+1.32),u=AC.createGain();u.gain.value=170;osc(u,'sine',9,s,s+1.32).connect(u);u.connect(q.frequency)}),
 march:(o)=>beats([1,0,2,2,1,0,2,0],(s,k)=>k===1?thud(o,s,95,.12,.12):puff(panTo(o,.3),s,'bandpass',2200,1,.06,.1)),
 oompah:(o)=>beats([1,0,2,0,1,0,2,0],(s,k,b)=>{if(k===1)note(o,'sawtooth',hz(b&1?45:43),s,.2,.12,{cut:500});else for(const n of [62,67])note(panTo(o,-.4),'square',hz(n),s,.12,.03,{cut:1500})}),
 pages:(o,T,r,n)=>spread(T,r,n,s=>{const F=filt(panTo(o,r()*1.2-.6),'bandpass',2600,.8),g=gainAt(F,[[s,0],[s+.12,.13],[s+.18,.03],[s+.26,.16],[s+.32,0]]);noise(g,s,s+.33);F.frequency.setValueAtTime(1500,s);F.frequency.linearRampToValueAtTime(4200,s+.3)}),
 bees:(o,T,r,n)=>spread(T,r,n,s=>{const P=AC.createStereoPanner();P.pan.setValueAtTime(-.8,s);P.pan.linearRampToValueAtTime(.8,s+2.2);P.connect(filt(o,'bandpass',900,.8));const g=gainAt(P,[[s,0],[s+1,.09],[s+2.2,0]]),q=osc(g,'sawtooth',215,s,s+2.21),u=AC.createGain();u.gain.value=14;osc(u,'sine',7,s,s+2.21).connect(u);u.connect(q.frequency)}),
 whale:(o,T,r,n)=>spread(T,r,n,s=>{const g=gainAt(filt(panTo(o,r()-.5),'lowpass',900),[[s,0],[s+.6,.1],[s+1.6,.07],[s+2.6,0]]),q=osc(g,'triangle',170,s,s+2.62);q.frequency.linearRampToValueAtTime(320,s+1);q.frequency.linearRampToValueAtTime(210,s+2.6)}),
 crack:(o,T,r,n)=>spread(T,r,n,s=>{for(let k=0;k<4;k++)puff(panTo(o,r()-.5),s+k*k*.02,'bandpass',1400+r()*2400,3,.06,.35/(k+1),.001);thud(o,s,70,.1,.3)}),
 pick:(o,T,r)=>beats([0,0,1,0,0,0,1,0],s=>{bellTone(panTo(o,.45),s,1830,.05,.3);puff(o,s,'bandpass',3200,3,.03,.2,.001)}),
 shipbell:(o,T,r,n)=>{for(let i=0;i<n;i++)for(const d of [0,.3])bellTone(panTo(o,-.5),beatAt(i*4,0)+d,1174,.07,1.4)},
 monkeys:(o,T,r,n)=>spread(T,r,n,s=>{const p=filt(panTo(o,r()*1.4-.7),'bandpass',1100,1.5);for(let k=0;k<4;k++)chirp(p,s+k*.15,420+k*60,760+k*80,.1,.09,'triangle')})};
// how loud each place is next to its tune, set by measuring: the tune ends up 4 to 9 dB above it
const PLACE=[3.2,2.0,1.0,1.0,1.0,1.12,1.41,0.89,1.0,1.41,1.12,0.71,2.51,1.41,1.12,1.0,0.79,1.0,2.0,1.12,1.0,0.63,1.0,1.0,1.0,1.58,2.0,0.79,2.82,1.0,0.71,1.58,1.0,1.41,3.2,1.0,1.41,1.0,1.26,1.58,1.0,1.0,1.12,1.58,0.32,1.0,1.0,1.0,0.71,1.0];
const WORLDS={};
LANDS.forEach((L,w)=>{WORLDS[w]=(o,T,r)=>{
 const room=hall(o,2.2,.55,250),far=AC.createGain(),tune=AC.createGain();far.gain.value=.8*PLACE[w];far.connect(o);far.connect(room);tune.gain.value=1.15;const side=panTo(o,w&1?-.25:.25);tune.connect(side);tune.connect(room);
 for(const [k,...how] of L.layers)LAYER[k](far,T,r,...how);
 L.tune.forEach((bar,b)=>{for(let i=0;i<8;i++){const c=bar[i];if(c==='.')continue;let n=1;while(i+n<8&&bar[i+n]==='.')n++;INST[L.inst](tune,hz(L.base+SCALE[+c]),beatAt(b*2+1,i),Math.min(n*.5*BEAT*.95,1.3))}})}});
function wind(o,T,r,f,v){const F=filt(o,'bandpass',f,.9),g=AC.createGain();g.connect(F);noise(g,0,T);g.gain.setValueAtTime(v*.5,0);const n=6;for(let i=1;i<=n;i++){const s=i*T/n,k=i===n?.5:.25+r()*.75;g.gain.linearRampToValueAtTime(v*k,s);F.frequency.linearRampToValueAtTime(i===n?f:f*(.7+r()*.8),s)}}
function drone(o,T,list,v,cut){const F=filt(o,'lowpass',cut),g=gainAt(F,[[0,v*.6],[T*.3,v],[T*.65,v*.5],[T,v*.6]]);for(const n of list)for(const d of [-6,6])osc(g,'sawtooth',hz(n),0,T,d)}
function bellTone(o,s,f,v,len){const g=gainAt(o,[[s,0],[s+.004,v],[s+len*.3,v*.35],[s+len,0]]);osc(g,'sine',f,s,s+len+.02);const h=gainAt(o,[[s,v*.35],[s+len*.3,0]]);osc(h,'sine',f*2.76,s,s+len*.3)}
Object.assign(window,{MASTER_SONG,playMaster,WORLDS,LANDS});
})();
