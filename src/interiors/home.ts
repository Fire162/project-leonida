import * as T from "three";
import type {Vec} from "../contract";

export const homeId="marina-safehouse";
export const homeSpots={
 entry:{x:0,z:4.55}, door:{x:0,z:5.12}, lamp:{x:-2.8,z:2.55}, bed:{x:-2.25,z:-3.55},
} as const;
type Footprint={x:number;z:number;w:number;d:number};
const shell:Footprint[]=[
 {x:-6.22,z:0,w:.22,d:11.52},{x:6.22,z:0,w:.22,d:11.52},{x:0,z:-5.66,w:12.5,d:.22},
 {x:-3.51,z:5.65,w:5.45,d:.22},{x:3.51,z:5.65,w:5.45,d:.22},
];
const partitions:Footprint[]=[
 {x:-4.01,z:-1.6,w:4.18,d:.17},{x:-.55,z:-1.6,w:.28,d:.17},
 {x:4.27,z:-1.6,w:3.74,d:.17},{x:.85,z:-1.6,w:.46,d:.17},
 {x:-.48,z:-3.67,w:.17,d:4.15},{x:1.18,z:-3.67,w:.17,d:4.15},
];
const furniture:Footprint[]=[
 {x:-5.27,z:1.54,w:1.19,d:2.77},{x:-3.31,z:1.28,w:1.02,d:1.46},
 {x:-2.86,z:3.8,w:.48,d:.48},{x:5.72,z:1.20,w:.86,d:4.12},
 {x:4.25,z:3.82,w:2.03,d:.89},{x:3.4,z:.8,w:.76,d:1.45},
 {x:-3.82,z:-4.04,w:1.87,d:2.28},{x:-5.23,z:-4.65,w:.62,d:.58},
 {x:-5.67,z:-2.47,w:.72,d:1.05},{x:5.37,z:-4.58,w:1.53,d:1.72},
 {x:3.81,z:-4.91,w:1.06,d:.74},{x:2.06,z:-4.79,w:.76,d:1.32},
 {x:1.74,z:4.6,w:1.18,d:.42},
];
const [sofaFoot,tableFoot,,cabinetEast,cabinetFront,islandFoot,bedFoot,nightstand,wardrobe,shower,vanity,,bench]=furniture;
const blockers=[...shell,...partitions,...furniture];
export function homeBlocked(x:number,z:number,r:number){
 if(![x,z,r].every(Number.isFinite)||r<0||Math.abs(x)>6.12-r||Math.abs(z)>5.62-r)return true;
 return blockers.some(p=>{
  const dx=Math.max(0,Math.abs(x-p.x)-p.w/2),dz=Math.max(0,Math.abs(z-p.z)-p.d/2);
  return Math.hypot(dx,dz)<=r;
 });
}
const walls=0xf1e7d7, trim=0xfaf4e9, walnut=0x754b36, brass=0xcd9e50, ink=0x243337;
export function buildMarinaLoft(bay:Vec){
 const g=new T.Group();g.name="Marina Loft • apartment";g.position.set(bay.x,bay.y,bay.z);
 const cube=new T.BoxGeometry(),sph=new T.SphereGeometry(1,12,8),cyl=new T.CylinderGeometry(1,1,1,12);
 const materials=new Map<number,T.MeshStandardMaterial>();
 function mat(color:number){
  let m=materials.get(color);if(!m){m=new T.MeshStandardMaterial({color,roughness:.72});materials.set(color,m);}return m;
 }
 function body(x:number,y:number,z:number,w:number,h:number,d:number,c:number|T.Material,geo:T.BufferGeometry=cube){
  const mesh=new T.Mesh(geo,typeof c==="number"?mat(c):c);mesh.scale.set(w,h,d);mesh.position.set(x,y,z);g.add(mesh);return mesh;
 }
 function volume(f:Footprint,height:number,color:number,y=height/2){body(f.x,y,f.z,f.w,height,f.d,color);}
 function frame(x:number,y:number,z:number,w:number,h:number,d:number,c:number){
  for(const sign of [-1,1]){
   body(x+sign*w/2,y,z,.052,h,d,c);
   body(x,y+sign*h/2,z,w+.05,.05,d,c);
  }
 }
 function plant(x:number,z:number,base=0){
  body(x,base+.19,z,.21,.38,.21,0xa96846,cyl);
  for(let i=0;i<8;i++){const phi=i*2.399, r=.11+.05*(i%3);
   const leaf=body(x+Math.cos(phi)*r,base+.46+i*.06,z+Math.sin(phi)*r,.13,.22,.07,i%2?0x496e54:0x3b6348,sph);
   leaf.rotation.z=Math.sin(phi)*.66;leaf.rotation.x=Math.cos(phi)*.61;}
 }
 function art(x:number,y:number,z:number,w:number,h:number,base:number){
  body(x,y,z,w,h,.045,trim);frame(x,y,z+.025,w,h,.04,walnut);
  body(x,y,z+.032,w*.68,h*.64,.015,base);
  body(x-w*.16,y+h*.10,z+.043,w*.23,h*.28,.012,0xf1c17b,sph);
  body(x,y-h*.09,z+.044,w*.54,h*.30,.01,0x516e67);
 }
 // White plaster, real ceiling, and satin oak with deliberately staggered joints.
 body(0,-.085,0,12.65,.17,11.6,0xb0825c);
 for(let row=0;row<32;row++){
  const z=-5.58+row*.36;
  for(let i=0;i<4;i++){
   const start=-6.26+i*3.13, edge=(row%3)*.5;
   const end=start+3.13;
   body((start+end)/2,.004,z,3.11,.009,.356,[0xbc946b,0xb58a61,0xc39a70,0xc49c75,0xb98e66][(row*7+i*3)%5]);
   if(i<3)body(end-edge,.01,z,.014,.006,.35,0xa27752);
  }
 }
 body(0,2.95,0,12.6,.2,11.6,0xeae3d5);
 shell.forEach(f=>{volume(f,2.92,walls);volume({...f,w:f.w+.025,d:f.d+.025},.13,trim);});
 partitions.forEach(f=>{volume(f,2.86,walls);volume({...f,w:f.w+.032,d:f.d+.032},.12,trim);});
 for(const x of [0,-1.35,1.69]){
  const z=x===0?5.55:-1.6,w=x===0?1.56:1.35;
  body(x,2.65,z,w,.51,.22,walls);
  body(x,2.33,z,w+.14,.078,.29,trim);
  for(const d of [-1,1])body(x+d*(w/2+.007),1.16,z,.08,2.4,.26,trim);
 }
 const door=body(0,1.17,5.64,1.48,2.34,.15,walnut);
 for(const x of [-.49,0,.49])body(x,1.2,5.557,.015,2.2,.02,0x583b31);
 body(.5,1.05,5.51,.23,.06,.12,brass);
 // Doormat and entry bench.
 body(0,.02,4.72,1.59,.025,.83,0x675b4e);
 for(let i=0;i<12;i++)body(-.72+i*.13,.038,4.72,.018,.009,.76,0x94806a);
 volume(bench,.48,walnut);body(1.74,.49,4.6,1.25,.08,.48,0xaa8461);
 for(let i=0;i<3;i++)body(2.16-i*.2,1.77,5.5,.055,.16,.1,brass);

 // Living room with layered upholstery, low pile rug, books and framed art.
 body(-4,.015,1.5,3.78,.027,3.68,0x7e9087);
 for(let i=0;i<13;i++)body(-4,.032,.01+i*.25,3.58,.007,.035,i%4===0?0xc6ad88:0x879d90);
 volume(sofaFoot,.35,0x675447,.24);
 body(-5.74,.63,1.54,.23,.88,2.77,0x9eab99);
 for(const z of [.7,1.55,2.4]){
  body(-5.2,.47,z,.93,.19,.77,0xb6c0ac);
  const pillow=body(-5.47,.78,z,.24,.42,.48,z<1?0xb77954:z<2?0xdac6a5:0x738c82);
  pillow.rotation.z=-.17;
 }
 for(const z of [.23,2.85])body(-5.24,.54,z,1.12,.48,.19,0x9eab99);
 const table=tableFoot;
 body(table.x,.47,table.z,table.w,.09,table.d,walnut);
 for(const x of [-.37,.37])for(const z of [-.55,.55])body(table.x+x,.22,table.z+z,.08,.45,.08,ink);
 body(-3.51,.54,1.49,.27,.043,.33,0x9b674e);body(-3.48,.571,1.44,.21,.03,.29,0xf0e1c3);
 body(-3.13,.575,.99,.055,.11,.055,0x668e86,cyl);
 art(-4.25,1.89,-1.48,1.66,1.13,0x8aab9b);
 plant(-5.69,4.88);plant(-4.8,3.81);
 const lampColor=new T.MeshStandardMaterial({color:0xefdbc2,emissive:0xf8b66c,emissiveIntensity:.34});
 body(-2.86,.04,3.8,.23,.09,.23,ink,cyl);body(-2.86,.73,3.8,.031,1.42,.031,ink,cyl);
 body(-2.86,1.49,3.8,.27,.34,.27,lampColor,cyl);
 const lamp=new T.PointLight(0xffbe77,22,7,2);lamp.position.set(-2.86,1.46,3.8);g.add(lamp);
 const ceilingLight=new T.PointLight(0xffe3bb,33,8,2);ceilingLight.position.set(2.95,2.51,1.7);g.add(ceilingLight);
 body(2.95,2.83,1.7,.23,.05,.23,0x9f7a55,cyl);body(2.95,2.64,1.7,.15,.24,.15,ink,cyl);

 // Kitchen with cabinet seams, stone counters, inset sink, stove and stools.
 for(const f of [cabinetEast,cabinetFront]){volume(f,.88,0x54706a);volume({...f,w:f.w+.07,d:f.d+.07},.095,0xd9d2c7,.925);
 }
 for(let i=0;i<5;i++){
  const z=-.4+i*.8;
  body(5.273,.48,z,.03,.67,.72,0x68857c);body(5.24,.66,z,.052,.035,.3,brass);
  body(5.88,2.11,z,.48,.68,.74,0x8a9b89);body(5.617,1.95,z,.042,.03,.22,brass);
 }
 body(5.4,.982,1.85,.59,.016,.55,0x747b79);body(5.4,.991,1.85,.43,.012,.38,0x4e5a59);
 body(5.69,1.12,2.02,.044,.28,.044,0xb8bcb5,cyl);body(5.54,1.25,2.02,.29,.04,.045,0xb8bcb5);
 body(5.65,.984,.26,.63,.023,.68,ink);
 for(const dx of [-.15,.15])for(const dz of [-.17,.17])body(5.65+dx,1,.26+dz,.108,.014,.108,0x3b4c50,cyl);
 const island=islandFoot;volume(island,.84,walnut);volume({...island,w:.99,d:1.56},.09,0xd0c3ab,.88);
 for(const z of [-.16,1.81]){
   body(3.40,.47,z,.28,.12,.28,0x936c4c,cyl);body(3.40,.25,z,.044,.49,.044,ink,cyl);
 }
 plant(4.68,3.83,.97);

 // Bedroom and bathroom, each physically separated by walls and door openings.
 volume(bedFoot,.36,walnut);body(-3.82,.43,-4.04,1.84,.21,2.24,0xeae2d1);
 body(-3.82,.77,-5.10,1.91,.9,.17,0x897257);
 body(-3.82,.57,-3.78,1.88,.12,1.65,0x809a8e);
 body(-3.82,.64,-3.21,1.90,.06,.39,0xbd9578);
 for(const x of [-4.26,-3.34])body(x,.58,-4.8,.67,.19,.43,trim,sph);
 volume(nightstand,.60,walnut);body(-5.23,.72,-4.65,.16,.24,.16,0xe4c7a1,cyl);
 volume(wardrobe,1.96,0x9b785d);
 for(const x of [-5.82,-5.45])body(x,1.09,-1.93,.032,.19,.052,brass);
 body(3.7,.009,-3.7,4.74,.019,4.14,0xc5cdc3);
 for(let i=0;i<9;i++)body(3.7,.022,-5.61+i*.46,4.65,.005,.014,0x98a8a1);
 volume(shower,.12,0xe2e9e4);
 const showerGlass=new T.MeshStandardMaterial({color:0x9ccac4,transparent:true,opacity:.25,depthWrite:false});
 body(4.61,1.12,-4.58,.047,2.03,1.67,showerGlass);body(5.37,2.20,-5.33,.05,.05,.23,brass);
 volume(vanity,.79,0x789386);body(3.81,.84,-4.91,1.11,.11,.78,trim);
 body(3.81,.905,-4.9,.42,.04,.29,0x9faeb0,sph);frame(3.81,1.61,-5.49,.9,.96,.065,brass);
 body(3.81,1.61,-5.515,.9,.96,.026,0xa3babc);
 body(2.06,.42,-4.91,.36,.25,.48,trim,sph);body(2.06,.64,-5.17,.39,.49,.19,trim);
 body(2.06,.23,-4.91,.28,.39,.31,trim);

 // Diffuse coastal light represented by layered inset window panels, not a live view.
 for(const [x,w] of [[-3.85,2.68],[3.74,2.65]] as const){
  const y=1.77,z=5.51;
  body(x,y,z,w,1.38,.044,0x9ebcc1);
  body(x,y-.3,z-.027,w-.08,.65,.022,0x6f9399);
  body(x,y-.44,z-.036,w-.08,.28,.019,0xafb9a5);
  frame(x,y,z-.065,w,1.44,.09,trim);
  body(x,y,z-.065,.054,1.44,.08,trim);
  body(x,y-.77,z-.054,w+.20,.075,.35,trim);
  for(const sign of [-1,1]){
   for(let i=0;i<5;i++)body(x+sign*(w/2+.16-i*.09),y,z-.19,.092,1.63,.095,i%2?0xe5d8be:0xf0e5cd);
  }
 }
 const windowLight=new T.PointLight(0xc0deff,31,9,2);windowLight.position.set(-3,2.39,4.76);g.add(windowLight);
 const bedroomLight=new T.PointLight(0xffe0bd,18,5.2,2);bedroomLight.position.set(-3.6,2.55,-3.2);g.add(bedroomLight);
 const bathroomLight=new T.PointLight(0xe7f5ee,13,4.4,2);bathroomLight.position.set(3.6,2.51,-3.9);g.add(bathroomLight);
 const ambient=new T.HemisphereLight(0xf2e8dd,0x6a8079,1.35);g.add(ambient);
 return {g,setLamp(on:boolean){lamp.visible=on;lampColor.emissiveIntensity=on?.34:0;},door,
  dispose(){g.removeFromParent();for(const m of materials.values())m.dispose();lampColor.dispose();showerGlass.dispose();cube.dispose();sph.dispose();cyl.dispose();}};
}
