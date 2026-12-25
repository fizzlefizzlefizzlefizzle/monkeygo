// Records MonkeyGo!'s music and puts it at the end of index.html.
// usage: node record.js <index.html> <work folder>       needs playwright and ffmpeg (libopus)
// The song itself comes from the page (SONG, PARTS, playStep). The prestige theme and the world sounds are in score.js.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const [,,file,work,only]=process.argv,SR=48000,LEAD=.1;fs.mkdirSync(work,{recursive:true});
(async()=>{
 const b=await chromium.launch(),score=fs.readFileSync(path.join(__dirname,'score.js'),'utf8');
 const open=async()=>{const p=await b.newPage();p.on('pageerror',e=>console.log('page error',e.message));await p.addInitScript(()=>{window.requestAnimationFrame=()=>0;window.setInterval=()=>0});await p.goto('file://'+path.resolve(file));await p.addScriptTag({content:score});return p};
 const pages=await Promise.all([open(),open(),open(),open()]);
 const jobs=await pages[0].evaluate(()=>[...SONG.map((q,i)=>['s'+i,'song',i]),...MASTER_SONG.map((q,i)=>['m'+i,'master',i]),...LANDS.map((L,k)=>{if(L.name!==ZONES[k].name)throw new Error('world '+k+' is '+ZONES[k].name);return['w'+k,'mood',k]})]);
 const list=only?jobs.filter(j=>new RegExp(only).test(j[0])):jobs,info={};
 const one=(p,[name,kind,k])=>p.evaluate(async([kind,k,sr,LEAD])=>{
  const fresh=len=>{AC=new OfflineAudioContext(2,len*sr|0,sr);const nb=AC.createBuffer(1,sr*1.2|0,sr),d=nb.getChannelData(0),R=seeded(99);for(let i=0;i<d.length;i++)d[i]=R()*2-1;sfxNoise=nb;band=null};
  let D,buf;
  if(kind==='song'){
   let st=0;for(let i=0;i<k;i++)st+=PARTS[SONG[i][0]].tune.length;const n=PARTS[SONG[k][0]].tune.length;D=n*BEAT*4;fresh(LEAD+D+1.6);musicOut=AC.createGain();addDepth(musicOut,AC.destination);
   for(let j=0;j<n*8;j++){musicStep=st*8+j;playStep(musicStep,LEAD+((j/8)|0)*BEAT*4+eighthAt(j%8))}buf=await AC.startRendering()}
  else if(kind==='master'){D=8*BEAT*4;fresh(LEAD+D+2.4);const o=AC.createGain();o.gain.value=.8;o.connect(AC.destination);playMaster(k,LEAD,o);buf=await AC.startRendering()}
  else{ // a loop: whatever rings on past the end is folded back over the start
   D=8*BEAT*4;const tail=3;fresh(D+tail);const o=AC.createGain();o.connect(AC.destination);WORLDS[k](o,D,seeded(1000+k*37));const raw=await AC.startRendering(),n=D*sr|0,pre=LEAD*sr|0,post=.2*sr|0;
   buf=new AudioBuffer({numberOfChannels:2,length:pre+n+post,sampleRate:sr});for(let c=0;c<2;c++){const a=raw.getChannelData(c),l=new Float32Array(n);for(let i=0;i<a.length;i++)l[i%n]+=a[i];const d=buf.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=l[(i-pre+n)%n]}}
  const L=buf.getChannelData(0),R=buf.getChannelData(1);let e=0,pk=0,first=0;for(let i=0;i<L.length;i++){e+=L[i]*L[i]+R[i]*R[i];const v=Math.max(Math.abs(L[i]),Math.abs(R[i]));if(v>pk)pk=v;if(!first&&v>.02)first=i/sr}
  const mixd=new Float32Array(L.length*2);for(let i=0;i<L.length;i++){mixd[2*i]=L[i];mixd[2*i+1]=R[i]}const u=new Uint8Array(mixd.buffer);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));
  return{D,rms:Math.sqrt(e/2/(L.length)),pk,first,data:btoa(s)}},[kind,k,SR,LEAD]);
 let next=0;await Promise.all(pages.map(async p=>{while(next<list.length){const j=list[next++],q=await one(p,j),raw=path.join(work,j[0]+'.f32');fs.writeFileSync(raw,Buffer.from(q.data,'base64'));
  let gain=1;if(j[1]==='mood')gain=Math.min(.03/q.rms,.5/q.pk);if(j[1]==='master')gain=.62;
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','f32le','-ar',SR,'-ac',2,'-i',raw,'-af','volume='+gain.toFixed(4),'-c:a','libopus','-b:a',j[1]==='mood'?'22k':j[1]==='song'?'60k':'44k','-vbr','on','-application','audio',path.join(work,j[0]+'.ogg')]);
  info[j[0]]={D:+q.D.toFixed(5)};console.log(j[0].padEnd(11),'len',q.D.toFixed(1),'rms',(q.rms*gain).toFixed(3),'peak',(q.pk*gain).toFixed(2),'first',q.first.toFixed(3),fs.statSync(path.join(work,j[0]+'.ogg')).size)}}));
 await b.close();
 fs.writeFileSync(path.join(work,'info.json'),JSON.stringify({...(fs.existsSync(path.join(work,'info.json'))?JSON.parse(fs.readFileSync(path.join(work,'info.json'))):{}),...info}));
 // Put every recording at the end of the page, the song's opening first. The game reads them by id when it needs them.
 const all=JSON.parse(fs.readFileSync(path.join(work,'info.json'))),names=Object.keys(all).filter(n=>fs.existsSync(path.join(work,n+'.ogg'))).sort((a,b)=>'swm'.indexOf(a[0])-'swm'.indexOf(b[0])||a.localeCompare(b,'en',{numeric:true}));
 // How loud each world's ambient noise is with its slider all the way up. A phone's small speaker plays the low notes of the song far more softly,
 // but birds, bubbles and ticks at full strength. So this measures what is left above 500 Hz, its loudest moment too, as well as the plain loudness.
 const measure=(n,f)=>{const r=execFileSync('sh',['-c','ffmpeg -hide_banner -i "$1" -af "$2"ebur128 -f null - 2>&1','x',path.join(work,n+'.ogg'),f]).toString();return[+r.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1],Math.max(...[...r.matchAll(/ M:\s*(-?[\d.]+)/g)].map(m=>+m[1]))]};
 const ambient=n=>{const [all]=measure(n,''),[small,moment]=measure(n,'highpass=f=500,highpass=f=500,');return 10**(Math.min(-44-all,-46-small,-42-moment)/20)};
 const tag=n=>'<script type="text/plain" id="tape-'+n+'" data-len="'+all[n].D+'" data-vol="'+(n[0]==='w'?ambient(n):1).toFixed(3)+'">'+fs.readFileSync(path.join(work,n+'.ogg')).toString('base64')+'</script>\n';
 let page=fs.readFileSync(file,'utf8').replace(/<!--tapes-->[\s\S]*<!--\/tapes-->\n?/,'');
 page=page.replace(/<\/body><\/html>\s*$/,()=>'<!--tapes-->\n'+names.map(n=>tag(n)+(n==='s0'?'<script>tapeReady()</script>\n':'')).join('')+'<!--/tapes-->\n</body></html>\n');fs.writeFileSync(file,page);console.log('page',page.length,'recordings',names.length);
})();
