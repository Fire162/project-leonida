import { chromium } from "@playwright/test";
import { preview } from "vite";
import assert from "node:assert/strict";

const server=await preview({preview:{host:"127.0.0.1",port:4190}});
const port=server.httpServer.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args:["--no-sandbox","--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader"]});
 const page=await browser.newPage({viewport:{width:1024,height:650}});
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto("http://127.0.0.1:"+port+"/?qa=1");
 await page.locator("#game[data-ready=true]").waitFor({timeout:40000});
 await page.getByTestId("start-game").click({force:true});
 const read=()=>page.evaluate(()=>window.leonidaQA.state);
 async function move(axis,target){
  const old=(await read()).position[axis];
  if(Math.abs(target-old)<.26)return;
  const dir=target>old?1:-1;
  const key=axis==="x"?(dir>0?"d":"a"):(dir>0?"s":"w");
  await page.keyboard.down(key);
  try {await page.evaluate(({axis,target})=>window.leonidaQA.advanceUntil(axis,target,.19),{axis,target});}
  finally{await page.keyboard.up(key);}
  const s=await read();
  assert.ok(Math.abs(s.position[axis]-target)<.55,"Could not walk "+axis+" to "+target+" from "+old+": "+JSON.stringify(s.position));
 }
 const press=()=>page.keyboard.press("e");
 await move("z",72.3);await move("x",43);
 await press();assert.equal((await read()).interior,"marina-safehouse");
 const start=(await read()).position, bay={x:start.x,z:start.z-4.55};
 if(process.env.LEONIDA_HOME_SCREENSHOT){await page.waitForTimeout(350);await page.screenshot({path:process.env.LEONIDA_HOME_SCREENSHOT,timeout:45000});}
 const x=(v)=>move("x",bay.x+v),z=(v)=>move("z",bay.z+v);
 await x(-1.73);await z(2.52);await press();
 await page.waitForFunction(()=>window.leonidaQA.state.mission.includes("Turn reading lamp on"));
 await x(-1.42);await z(-3.44);await press();
 assert.match(await page.locator("[data-hud=toast]").innerText(),/Rested/);
 await z(-2.19);
 await page.keyboard.down("a");
 try{await page.evaluate(({x})=>window.leonidaQA.advanceUntil("x",x-7,.19),bay);}finally{await page.keyboard.up("a");}
 assert.ok((await read()).position.x>bay.x-5.9,"Bedroom wall allowed escape");
 await x(-1.50);await z(.25);await x(1.78);await z(-3.35);
 assert.equal((await read()).interior,"marina-safehouse");
 await z(.25);await x(0);await z(4.65);
 assert.match((await read()).mission,/Leave Marina Loft/);
 await press();assert.equal((await read()).interior,null);
 assert.ok(Math.abs((await read()).position.z-72.5)<.5);
 assert.deepEqual(errors,[]);
 console.log("Loft entered from street, lamp switched, bed used, walls blocked motion, bathroom reached, and front door returned to street.");
}finally{await browser?.close();await new Promise(resolve=>server.httpServer.close(resolve));}
