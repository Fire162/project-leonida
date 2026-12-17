import assert from "node:assert/strict";
import {preview} from "vite";
import {chromium} from "@playwright/test";

const server=await preview({preview:{host:"127.0.0.1",port:4173}});
const address=server.httpServer.address();
const origin="http://127.0.0.1:"+address.port;
let browser;
try{
 browser=await chromium.launch({
  executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args:["--no-sandbox","--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader"],
});
 const page=await browser.newPage({viewport:{width:640,height:480}});
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto(origin+"/?qa=1");
 await page.getByTestId("start-game").click({timeout:30000});
 const read=()=>page.evaluate(()=>window.leonidaQA?.state);
 const ready=()=>page.waitForFunction(()=>window.leonidaQA?.state?.contract);
 await ready();
 async function moveToward(axis,to){
  for(let attempt=0;attempt<3;attempt++){
   const s=await read(),d=to-s.position[axis];
   if(Math.abs(d)<1.25)return;
   const dir=d>0?1:-1;
   const key=axis==="x"?(dir>0?"d":"a"):(dir>0?"s":"w");
   await page.keyboard.down(key);
   try{
    await page.evaluate(({axis,to})=>window.leonidaQA.advanceUntil(axis,to),{axis,to});
   }catch(err){throw new Error("Could not walk "+axis+" toward "+to+"; reached "+JSON.stringify((await read()).position),{cause:err});}finally{await page.keyboard.up(key);}
   // Stop motion briefly before choosing the next axis.
   await page.waitForTimeout(150);
  }
  assert.ok(Math.abs((await read()).position[axis]-to)<2,"Could not walk "+axis+" toward "+to+"; reached "+JSON.stringify((await read()).position));
 }
 async function visit(path=[]){
  const s=await read(), target=s.contract.position;
  console.log("Walking to "+s.contract.label, s.position, target);
  for(const [axis,v] of path)await moveToward(axis,v);
  await moveToward("x",target.x);
  await moveToward("z",target.z);
  assert.ok(Math.hypot((await read()).position.x-target.x,(await read()).position.z-target.z)<4.2,JSON.stringify(await read()));
  await page.keyboard.press("e");
  await page.waitForFunction(({title,progress})=>{
    const next=window.leonidaQA.state.contract;
    return !next||next.progress!==progress||next.title!==title;
  },s.contract);
 }
 const initial=await read();
 await page.keyboard.press("e");
 assert.equal((await read()).contract.progress,"0/3","Remote E must not advance the mission");
 await visit();
 assert.match(await page.locator("[data-hud=contract-title]").innerText(),/HARBOR LIGHTS/);
 await visit();
 await visit();
 await visit();
 assert.equal((await read()).cash-initial.cash,220);
 assert.equal((await read()).contract.title,"Last Call Courier");
 await visit();
 assert.ok((await read()).contract.seconds>0);
 await visit([["z",49]]);
 await visit();
 await visit([["z",56]]);
 assert.equal((await read()).cash-initial.cash,580);
 assert.equal((await read()).contract,null);
 await page.keyboard.press("e");
 assert.equal((await read()).cash-initial.cash,580);
 assert.deepEqual(errors,[]);
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await mobile.goto(origin+"/?qa=1");
 await mobile.getByTestId("start-game").tap({timeout:30000});
 const objective=mobile.locator("[data-hud=contract]");
 await objective.waitFor({state:"visible"});
 assert.match(await objective.innerText(),/HARBOR LIGHTS/);
 assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=390));
 console.log("Both contracts completed in Chromium through keyboard input; rewards, range guards, mobile objective and overflow checked.");
}finally{await browser?.close();await new Promise(resolve=>server.httpServer.close(resolve));}
