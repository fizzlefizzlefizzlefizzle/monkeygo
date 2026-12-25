// Takes the little pictures on the Levels page: one of every world, straight from the game.
//   NODE_PATH=/opt/node-tools/node_modules node tools/level-pictures.js index.html
// They are stored as one line of JSON in <script id="levelpics">. Run it again whenever the worlds change.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
(async()=>{
 const file=path.resolve(process.argv[2]),b=await chromium.launch(),p=await b.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>{throw e});
 await p.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(4242)});
 await p.goto('file://'+file);await p.waitForTimeout(300);
 const pics=await p.evaluate(()=>{
  intro=null;$('intro').hidden=true;save.tut=1;const out=[],c=document.createElement('canvas');c.width=300;c.height=150;const g=c.getContext('2d');g.imageSmoothingQuality='high';
  for(let i=0;i<ZONES.length;i++){
   start(i);for(let k=0;k<90;k++){t+=1/60;aimCamera(1/60)}
   attached=null;hazards=[];pops=[];banner=0;m.x+=700;m.y=base(m.x)+260;for(let k=0;k<240;k++){t+=1/60;aimCamera(1/60)}
   launch={part:1};for(let k=0;k<3;k++)draw(1/60);launch=null;
   const s=ctx.canvas,w=s.width*.8,h=w/2;g.drawImage(s,s.width*.1,Math.max(0,(s.height-h)*.42),w,Math.min(h,s.height),0,0,300,150);out.push(c.toDataURL('image/webp',.72));
  }
  return out});
 await b.close();
 let s=fs.readFileSync(file,'utf8');const line='<script type="application/json" id="levelpics">'+JSON.stringify(pics)+'</script>\n',at=s.indexOf('<script type="application/json" id="levelpics">');
 if(at>=0)s=s.slice(0,at)+line+s.slice(s.indexOf('\n',at)+1);else s=s.replace('</script><!--tapes-->\n',()=>'</script>\n'+line+'<!--tapes-->\n');
 fs.writeFileSync(file,s);console.log(pics.length+' pictures, '+Math.round(line.length/1024)+' KB');
})();
