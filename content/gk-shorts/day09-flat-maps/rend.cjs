const {chromium}=require('playwright');const fs=require('fs');const {spawn}=require('child_process');
const [,,mode,arg,out]=process.argv;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
 p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>console.log('LOG',m.text()));
 const T=JSON.parse(fs.readFileSync('timing.json'));const Wd=JSON.parse(fs.readFileSync('words.json'));
 await p.addInitScript(([T,Wd])=>{window.TIMING=T;window.WORDS=Wd},[T,Wd]);
 await p.goto('http://127.0.0.1:8126/film.html');await p.evaluate(()=>init());
 const grab=async t=>{await p.evaluate(t=>render(t),t);const d=await p.evaluate(()=>document.getElementById('c').toDataURL('image/png').split(',')[1]);return Buffer.from(d,'base64')};
 if(mode==='stills'){for(const t of arg.split(',').map(Number)){fs.writeFileSync(`${out}_${t.toFixed(2)}.png`,await grab(t))}}
 else{const [a,z]=arg.split(':').map(Number);const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','30','-i','-','-c:v','libx264','-crf','14','-preset','medium','-pix_fmt','yuv420p',out]);
  for(let f=Math.round(a*30);f<Math.round(z*30);f++){const buf=await grab(f/30);if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r))}
  ff.stdin.end();await new Promise(r=>ff.on('close',r))}
 await b.close()})();
