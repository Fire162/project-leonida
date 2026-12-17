import assert from "node:assert/strict";
import {test} from "node:test";
import {approach,residentIntent,residentPose,sidewalkRoute} from "../src/city/residents";

test("rounded block paths remain on the intended side through corners and wrap continuously",()=>{
  const route=sidewalkRoute(0,48,96,144);
  for(let s=0;s<route.total;s+=.1){
    const p=residentPose(route,s,false);
    assert.ok(p.x>=7.8-1e-6&&p.x<=88.2+1e-6);
    assert.ok(p.z>=55.8-1e-6&&p.z<=136.2+1e-6);
    const q=residentPose(route,s+.1,false);
    assert.ok(Math.hypot(q.x-p.x,q.z-p.z)<.10001);
    assert.ok(q.dx*p.dx+q.dz*p.dz>.96);
  }
  assert.deepEqual(residentPose(route,0,false),residentPose(route,route.total,false));
});
test("opposing residents face along their direction of travel",()=>{
  const route=sidewalkRoute(0,48,96,144);
  const a=residentPose(route,30,false),b=residentPose(route,30,true);
  assert.deepEqual([a.x,a.z],[b.x,b.z]);
  assert.ok(a.dx*b.dx+a.dz*b.dz<-.99);
});
test("nearby blocked path yields while footsteps vary with a pause and rain",()=>{
  const at={x:0,z:0},forward={x:0,z:1};
  const step=(player:{x:number;z:number}|null, walkerAhead=false, paused=false, wet=false)=>
    residentIntent(at,forward,player,walkerAhead,paused,wet,1.5);
  assert.equal(step({x:0,z:1}).pace,0);
  assert.equal(step({x:.4,z:1}).mode,"yield");
  assert.ok(step({x:.4,z:1}).look.x>0);
  assert.equal(step({x:2,z:1}).mode,"walk");
  assert.equal(step(null,true).pace,1.5*.3);
  assert.equal(step(null,false,true).mode,"pause");
  assert.ok(step(null,false,false,true).pace>step(null).pace);
  assert.equal(approach(0,1,3,.1),3*.1);
  assert.equal(approach(1,0,3,.5),0);
});

test("city residents walk in the scene, yield to the player, then resume",async()=>{
  const [{Scene},{createBus,initialState},{createCity},{roadLoops,plots,spawn,district}] = await Promise.all([
    import("three"), import("../src/core"), import("../src/city"), import("../src/world/geography"),
  ]);
  const state=initialState(spawn);
  state.playing=true;
  const ctx={scene:new Scene(),state,bus:createBus()} as import("../src/contract").Context;
  const city=createCity(ctx,{ground:()=>0,blocked:()=>false,roadLoops,plots,spawn,district,gravity(){}});
  const actor=()=>state.actors.find(a=>a.id==="city:resident0")!;
  const tick=(ticks:number)=>{for(let i=0;i<ticks;i++)city.update!(.05);};
  tick(1);
  const start=actor().position;
  tick(24);
  const walking=actor().position;
  assert.ok(start.x-walking.x>.5);
  state.position={x:walking.x-1.5,y:0,z:walking.z};
  tick(12);
  assert.equal(actor().name,"Resident · yielding");
  const stalled=actor().position;
  tick(12);
  assert.equal(actor().position.x,stalled.x);
  state.position={...spawn};
  tick(28);
  assert.equal(actor().name,"Resident · walking");
  assert.ok(stalled.x-actor().position.x>.5);
  city.dispose!();
  assert.equal(ctx.scene.children.length,0);
});
