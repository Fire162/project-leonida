import {test} from "node:test";
import assert from "node:assert/strict";
import {Scene} from "three";
import {buildMarinaLoft,homeBlocked,homeSpots} from "../src/interiors/home";
import {createInteriors,roomBay} from "../src/interiors";
import {createBus,initialState} from "../src/core";
import type {Context,World} from "../src/contract";
const r=.31;
test("loft routes clear both interior doorways but block walls and furniture",()=>{
 for(const p of Object.values(homeSpots))assert.equal(homeBlocked(p.x,p.z,r),false);
 for(const x of [-1.42,0,1.78])assert.equal(homeBlocked(x,-1.6,r),false);
 for(const [x,z] of [[-4,-1.6],[4,-1.6],[-3.82,-4.04],[-5.27,1.54],[6.19,0],[0,5.5],[NaN,0]])
  assert.equal(homeBlocked(x,z,r),true);
});
test("home scene has furnishings and controllable lighting",()=>{
 const home=buildMarinaLoft(roomBay(0));
 const nodes=home.g.children;
 assert.ok(nodes.length>200);
 const light=nodes.find(o=>o.type==="PointLight");
 assert.equal(light?.visible,true);
 home.setLamp(false);assert.equal(light?.visible,false);
 home.setLamp(true);assert.equal(light?.visible,true);
 home.dispose();
});
test("enter, toggle lamp, rest, and exit through the real game interaction bus",()=>{
 const scene=new Scene(),bus=createBus(),state=initialState();state.playing=true;
 const ctx={scene,bus,state} as Context;
 const world={ground:()=>0,district:()=>"Marina",plots:[{id:"marina-safehouse",name:"Marina Loft",x:43,z:70,style:"safehouse"}]} as unknown as World;
 const s=createInteriors(ctx,world),bay=roomBay(0);
 const notes:string[]=[];
 bus.on("teleport",p=>{state.position={...p};});bus.on("toast",t=>notes.push(t));
 const interact=()=>bus.emit("interact",undefined);
 interact();assert.equal(state.interior,null);
 state.position={x:43,y:0,z:72.5};interact();
 assert.equal(state.interior,"marina-safehouse");
 assert.deepEqual(state.position,{x:bay.x,y:0,z:bay.z+homeSpots.entry.z});
 const moveNear=(v:{x:number;z:number})=>{state.position={x:bay.x+v.x,y:0,z:bay.z+v.z};};
 moveNear(homeSpots.lamp);interact();assert.equal(notes.at(-1),"Reading lamp off");
 moveNear(homeSpots.bed);state.health=25;state.stamina=10;interact();
 assert.equal(state.health,100);assert.equal(state.stamina,100);
 moveNear(homeSpots.door);interact();assert.equal(state.interior,null);
 assert.equal(state.position.z,72.5);
 interact();moveNear(homeSpots.lamp);interact();assert.equal(notes.at(-1),"Reading lamp on");
 s.dispose?.();assert.equal(scene.children.length,0);
});
