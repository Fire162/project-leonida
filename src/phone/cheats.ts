import type { Bus } from "../contract";

export type Cheat={text:string;code:string;title:string;apply:(bus:Bus)=>void};
export const CHEATS = [
 {text:"MOONMODE",code:"#6666#",title:"Moon gravity",apply:(b:Bus)=>b.emit("gravity",1.62)},
 {text:"HIGHGRAV",code:"#4444#",title:"Heavy gravity",apply:(b:Bus)=>b.emit("gravity",25)},
 {text:"EARTHMODE",code:"#1010#",title:"Normal gravity",apply:(b:Bus)=>b.emit("gravity",9.81)},
 {text:"GODMODE",code:"#1111#",title:"Arcade shield toggled",apply:(b:Bus)=>b.emit("god",undefined)},
 {text:"CLEARCOPS",code:"#0000#",title:"Patrol challenge ended",apply:(b:Bus)=>b.emit("set-wanted",0)},
 {text:"MAXCOPS",code:"#5555#",title:"Five-star challenge",apply:(b:Bus)=>b.emit("set-wanted",5)},
 {text:"SPAWNSUPER",code:"#7777#",title:"Sport coupe requested",apply:(b:Bus)=>b.emit("spawn","sports")},
 {text:"SPAWNCHOPPER",code:"#8888#",title:"Helicopter requested",apply:(b:Bus)=>b.emit("spawn","helicopter")},
 {text:"SUPERJUMP",code:"#3333#",title:"Super jump toggled",apply:(b:Bus)=>b.emit("superjump",undefined)},
 {text:"STORM",code:"#2020#",title:"Storm watch",apply:(b:Bus)=>b.emit("weather","storm")},
 {text:"SUNNY",code:"#3030#",title:"Clear skies",apply:(b:Bus)=>b.emit("weather","sunny")},
 {text:"CASHFLOW",code:"#2222#",title:"$100,000 arcade bonus",apply:(b:Bus)=>b.emit("cash",100000)},
] satisfies Cheat[];
export const findCheat=(raw:string):Cheat|undefined=>{
 const key=raw.trim().toUpperCase();
 return CHEATS.find(c=>c.text===key||c.code===key);
};
