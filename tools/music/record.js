// Records MonkeyGo!'s music and puts it at the end of index.html.
// usage: node record.js <index.html> <work folder>       needs playwright and ffmpeg (libopus)
// The song itself comes from the page (SONG, PARTS, playStep). The prestige theme and the world sounds are in score.js.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const [,,file,work,only]=process.argv,SR=48000,LEAD=.1,BANDGAIN=.72,TUNELEVEL=-28.5,BEDLEVEL=-38;fs.mkdirSync(work,{recursive:true});
const loudRaw=f=>+execFileSync('sh',['-c','ffmpeg -hide_banner -f f32le -ar '+SR+' -ac 2 -i "$1" -af ebur128 -f null - 2>&1 | grep I: | tail -1','x',f]).toString().match(/-?[\d.]+/)[0];
(async()=>{
 const b=await chromium.launch(),score=fs.readFileSync(path.join(__dirname,'score.js'),'utf8');
 const open=async()=>{const p=await b.newPage();p.on('pageerror',e=>console.log('page error',e.message));await p.addInitScript(()=>{window.requestAnimationFrame=()=>0;window.setInterval=()=>0});await p.goto('file://'+path.resolve(file));await p.addScriptTag({content:score});return p};
 const pages=await Promise.all([open(),open(),open(),open()]);
 const jobs=await pages[0].evaluate(()=>[...SONG.map((q,i)=>['s'+i,'song',i]),...TUNES.map((q,i)=>['l'+i,'tune',i]),...MASTER_SONG.map((q,i)=>['m'+i,'master',i]),...LANDS.map((L,k)=>{if(L.name!==ZONES[k].name)throw new Error('world '+k+' is '+ZONES[k].name);return['w'+k,'mood',k]})]);
 const list=only?jobs.filter(j=>new RegExp(only).test(j[0])):jobs,info={};
 const one=(p,[name,kind,k])=>p.evaluate(async([kind,k,sr,LEAD])=>{
  const fresh=len=>{AC=new OfflineAudioContext(2,len*sr|0,sr);const nb=AC.createBuffer(1,sr*1.2|0,sr),d=nb.getChannelData(0),R=seeded(99);for(let i=0;i<d.length;i++)d[i]=R()*2-1;sfxNoise=nb;band=null};
  let D,buf;
  if(kind==='song'){
   let st=0;for(let i=0;i<k;i++)st+=PARTS[SONG[i][0]].tune.length;const n=PARTS[SONG[k][0]].tune.length;D=n*BEAT*4;fresh(LEAD+D+1.6);const o=AC.createGain();o.connect(AC.destination);
   for(let j=0;j<n*8;j++){playBand(st*8+j,LEAD+((j/8)|0)*BEAT*4+eighthAt(j%8),o)}buf=await AC.startRendering()}
  else if(kind==='tune'){ // the tune by itself, on the song's own instrument
   const [name,up]=TUNES[k],P=PARTS[name],n=P.tune.length;D=n*BEAT*4;fresh(LEAD+D+1.6);musicOut=AC.createGain();addDepth(musicOut,AC.destination);
   P.tune.forEach((bar,b)=>bar.forEach((v,j)=>{if(v)LEADS[P.lead](LEAD+b*BEAT*4+eighthAt(j),hz(v+up))}));buf=await AC.startRendering()}
  else if(kind==='master'){D=8*BEAT*4;fresh(LEAD+D+2.4);const o=AC.createGain();o.gain.value=.8;o.connect(AC.destination);playMaster(k,LEAD,o);buf=await AC.startRendering()}
  else{ // a loop: whatever rings on past the end is folded back over the start
   D=8*BEAT*4;const tail=3;fresh(D+tail);const o=AC.createGain();o.connect(AC.destination);WORLDS[k](o,D,seeded(1000+k*37));const raw=await AC.startRendering(),n=D*sr|0,pre=LEAD*sr|0,post=.2*sr|0;
   buf=new AudioBuffer({numberOfChannels:2,length:pre+n+post,sampleRate:sr});for(let c=0;c<2;c++){const a=raw.getChannelData(c),l=new Float32Array(n);for(let i=0;i<a.length;i++)l[i%n]+=a[i];const d=buf.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=l[(i-pre+n)%n]}}
  const L=buf.getChannelData(0),R=buf.getChannelData(1);let e=0,pk=0,first=0;for(let i=0;i<L.length;i++){e+=L[i]*L[i]+R[i]*R[i];const v=Math.max(Math.abs(L[i]),Math.abs(R[i]));if(v>pk)pk=v;if(!first&&v>.02)first=i/sr}
  const mixd=new Float32Array(L.length*2);for(let i=0;i<L.length;i++){mixd[2*i]=L[i];mixd[2*i+1]=R[i]}const u=new Uint8Array(mixd.buffer);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));
  return{D,rms:Math.sqrt(e/2/(L.length)),pk,first,data:btoa(s)}},[kind,k,SR,LEAD]);
 let next=0;await Promise.all(pages.map(async p=>{while(next<list.length){const j=list[next++],q=await one(p,j),raw=path.join(work,j[0]+'.f32');fs.writeFileSync(raw,Buffer.from(q.data,'base64'));
  let gain=1;if(j[1]==='mood')gain=Math.min(.03/q.rms,.5/q.pk);if(j[1]==='master')gain=.62;if(j[1]==='song')gain=BANDGAIN;if(j[1]==='tune')gain=Math.min(2.6,10**((TUNELEVEL-loudRaw(raw))/20));
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','f32le','-ar',SR,'-ac',2,'-i',raw,'-af','volume='+gain.toFixed(4)+(j[1]==='song'?',acompressor=threshold=-20dB:ratio=2.2:attack=12:release=140:knee=6:makeup=1.35':''),'-c:a','libopus','-b:a',{mood:'22k',song:'60k',tune:'36k',master:'44k'}[j[1]],'-vbr','on','-application','audio',path.join(work,j[0]+'.ogg')]);
  info[j[0]]={D:+q.D.toFixed(5)};console.log(j[0].padEnd(11),'len',q.D.toFixed(1),'rms',(q.rms*gain).toFixed(3),'peak',(q.pk*gain).toFixed(2),'first',q.first.toFixed(3),fs.statSync(path.join(work,j[0]+'.ogg')).size)}}));
 await b.close();
 fs.writeFileSync(path.join(work,'info.json'),JSON.stringify({...(fs.existsSync(path.join(work,'info.json'))?JSON.parse(fs.readFileSync(path.join(work,'info.json'))):{}),...info}));
 // Put every recording at the end of the page, the song's opening first. The game reads them by id when it needs them.
 const all=JSON.parse(fs.readFileSync(path.join(work,'info.json'))),names=Object.keys(all).filter(n=>fs.existsSync(path.join(work,n+'.ogg'))).sort((a,b)=>'slwm'.indexOf(a[0])-'slwm'.indexOf(b[0])||a.localeCompare(b,'en',{numeric:true}));
 const loud=n=>+execFileSync('sh',['-c','ffmpeg -hide_banner -i "$1" -af ebur128 -f null - 2>&1 | grep "I:" | tail -1','x',path.join(work,n+'.ogg')]).toString().match(/-?[\d.]+/)[0];
 const tag=n=>'<script type="text/plain" id="tape-'+n+'" data-len="'+all[n].D+'" data-vol="'+(n[0]==='w'?Math.min(3,10**((BEDLEVEL-loud(n))/20)):1).toFixed(3)+'">'+fs.readFileSync(path.join(work,n+'.ogg')).toString('base64')+'</script>\n';
 let page=fs.readFileSync(file,'utf8').replace(/<!--tapes-->[\s\S]*<!--\/tapes-->\n?/,'');
 page=page.replace(/<\/body><\/html>\s*$/,()=>'<!--tapes-->\n'+names.sort((a,b)=>(b==='s0')-(a==='s0')||(b==='l0')-(a==='l0')).map(n=>tag(n)+(n==='l0'?'<script>tapeReady()</script>\n':'')).join('')+'<!--/tapes-->\n</body></html>\n');fs.writeFileSync(file,page);console.log('page',page.length,'recordings',names.length);
})();
