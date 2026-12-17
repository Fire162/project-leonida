import type {Scene,PerspectiveCamera,WebGLRenderer,Vector3} from "three";
export type Weather="sunny"|"rain"|"storm"|"fog";
export type VehicleKind="sports"|"patrol"|"bike"|"helicopter"|"boat";
export type Vec={x:number;y:number;z:number};
export type Plot={id:string;x:number;z:number;name:string;style:"villa"|"shop"|"safehouse";rotation?:number};
export type Character={name:string;position:Vec;heading:number;health:number;stamina:number};
export type Actor={id:string;name:string;position:Vec;kind:"traffic"|"resident"|"warden"|"poi"|"vehicle";color?:string};
export type ContractObjective={title:string;label:string;position:Vec;prompt:string;progress:string;seconds:number|null};
export type State={playing:boolean;active:0|1;characters:[Character,Character];position:Vec;heading:number;cash:number;health:number;stamina:number;wanted:number;weather:Weather;density:number;gravity:number;god:boolean;superjump:boolean;time:number;speed:number;vehicle:VehicleKind|null;interior:string|null;noise:number;search:Vec|null;waypoint:Vec|null;surface:string;actors:Actor[];feed:string[];mission:string;contract:ContractObjective|null;switching:boolean};
export type Events={
  "gravity":number;"weather":Weather;"cash":number;"set-wanted":number;"alert":{amount:number;message:string;position?:Vec};
  "spawn":VehicleKind;"god":undefined;"superjump":undefined;"switch":undefined;"interact":undefined;"action":undefined;
  "toast":string;"arrive":string;"respawn":undefined;"waypoint":Vec|null;"teleport":Vec; "phone":boolean;
};
export interface Bus{on<K extends keyof Events>(event:K,listener:(payload:Events[K])=>void):()=>void;emit<K extends keyof Events>(event:K,payload:Events[K]):void}
export type Input={held:Set<string>;pressed:Set<string>;lookX:number;lookY:number;capture:boolean};
export type Context={scene:Scene;camera:PerspectiveCamera;renderer:WebGLRenderer;bus:Bus;state:State;input:Input;canvas:HTMLCanvasElement;hud:HTMLElement};
export interface System {fixed?(dt:number):void;update?(dt:number):void;dispose?():void}
export interface World extends System {ground(x:number,z:number):number;blocked(x:number,z:number,r:number):boolean;district(x:number,z:number):string;roadLoops:readonly (readonly Vec[])[];plots:readonly Plot[];spawn:Vec;gravity(number:number):void;interiorBlocked?(x:number,z:number,r:number):boolean;landing?(p:Vector3):boolean}
export const bounds=2000;
export const copy=(p:Vec):Vec=>({x:p.x,y:p.y,z:p.z});
export const distance=(a:Vec,b:Vec)=>Math.hypot(a.x-b.x,a.z-b.z);
export const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
