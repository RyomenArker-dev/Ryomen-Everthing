const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage({viewport:{width:1080,height:1920}});
 const T=JSON.parse(fs.readFileSync('timing.json'));const Wd=JSON.parse(fs.readFileSync('words.json'));
 await p.addInitScript(([T,Wd])=>{window.TIMING=T;window.WORDS=Wd},[T,Wd]);
 await p.goto('http://127.0.0.1:8127/film.html');await p.waitForFunction(()=>window.init);await p.evaluate(()=>init());
 await p.evaluate(()=>{render(11.0);document.querySelectorAll('.grp').forEach(g=>g.style.display='none');__cam.position.set(0,32,470);__cam.lookAt(0,4,0);__draw()});
 await p.screenshot({path:'../thumbs/bg10.png'});await b.close()})();
