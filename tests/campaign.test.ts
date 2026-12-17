import {test} from "node:test";
import assert from "node:assert/strict";
import {canTalk,campaign,currentStop,progressCampaign,startCampaign,stepCampaign} from "../src/campaign";
test("both contracts advance in order and pay only once",()=>{
 let s=startCampaign();
 const rewards=[];
 for(const job of campaign)for(const stop of job.stops){
  assert.equal(currentStop(s),stop);
  const next=progressCampaign(s);s=next.state;rewards.push(next.reward);
 }
 assert.deepEqual(rewards,[0,0,0,220,0,0,0,360]);
 assert.equal(currentStop(s),undefined);
 assert.equal(progressCampaign(s).reward,0);
});
test("courier clock starts only when accepted and expiration returns to briefing",()=>{
 const ready={job:1,stop:0,left:0},accepted=progressCampaign(ready).state;
 assert.equal(stepCampaign(ready,60).state,ready);
 assert.equal(accepted.left,65);
 const partial=stepCampaign(progressCampaign(accepted).state,12).state;
 assert.equal(partial.stop,2);assert.equal(partial.left,53);
 assert.deepEqual(stepCampaign(partial,53),{state:ready,expired:true});
 assert.equal(progressCampaign(ready).state.left,65);
});
test("ground contact rejects distant and vertically separated interactions",()=>{
 const target={x:10,y:0,z:10};
 assert.ok(canTalk({x:13,y:0,z:12},target));
 assert.ok(!canTalk({x:14,y:0,z:14},target));
 assert.ok(!canTalk({x:10,y:2.3,z:10},target));
});

import {Scene} from "three";
import {createCampaign} from "../src/campaign-world";
import {createBus,initialState} from "../src/core";
import type {Context,World} from "../src/contract";
test("game interaction bus advances the waterfront job and pays through cash events",()=>{
 const state=initialState(),bus=createBus(),scene=new Scene();
 const ctx={state,bus,scene} as Context;
 const system=createCampaign(ctx,{ground:()=>0} as unknown as World);
 state.playing=true;
 bus.on("cash",amount=>state.cash+=amount);
 const press=()=>bus.emit("interact",undefined);
 system.update!(.016);
 assert.equal(state.contract?.title,"Harbor Lights");
 press();system.update!(.016);
 assert.equal(state.contract?.progress,"0/3");
 for(const p of campaign[0].stops){
  state.position={x:p.x,y:0,z:p.z};
  state.vehicle="sports";press();state.vehicle=null;
  state.interior="indoor";press();state.interior=null;
  press();system.update!(.016);
 }
 assert.equal(state.cash,220);
 assert.match(state.contract?.title??"",/Courier/);
 system.dispose!();
 assert.equal(state.contract,null);
 assert.equal(scene.children.length,0);
});
