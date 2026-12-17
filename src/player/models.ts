import * as T from "three";
import type { VehicleKind } from "../contract";
const material = (color: number, metalness=0, roughness=.65) => new T.MeshStandardMaterial({color,metalness,roughness});
const black=material(0x121821), rubber=material(0x16161a), glass=material(0x354e64,.45,.22), chrome=material(0xb5c7cb,.76,.25);
const front=new T.MeshBasicMaterial({color:0xffedbd}), rear=new T.MeshBasicMaterial({color:0xff3939});
function p(g:T.Group,geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number){
 const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;
}
function box(g:T.Group, w:number,h:number,l:number,m:T.Material,x=0,y=0,z=0){return p(g,new T.BoxGeometry(w,h,l),m,x,y,z)}
function wheel(g:T.Group,x:number,y:number,z:number,r:number){
 const node=new T.Group();node.position.set(x,y,z);g.add(node);
 p(node,new T.CylinderGeometry(r,r,.29,14),rubber,0,0,0).rotation.z=Math.PI/2;
 p(node,new T.CylinderGeometry(r*.56,r*.56,.306,10),chrome,0,0,0).rotation.z=Math.PI/2;
 for(let i=0;i<5;i++){const a=i*Math.PI*2/5;const s=box(node,.32,r*.12,r*.43,black,0,Math.sin(a)*r*.23,Math.cos(a)*r*.23);s.rotation.x=-a;}
 return node;
}
function wedge(g:T.Group, vertices:number[], mat:T.Material) {
 const geo=new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(vertices,3));
 geo.setIndex([0,1,2,0,2,3,4,6,5,4,7,6,0,5,1,0,4,5,1,6,2,1,5,6,2,7,3,2,6,7,3,4,0,3,7,4]);geo.computeVertexNormals();return p(g,geo,mat,0,0,0);
}
function shell(g:T.Group,m:T.Material, w:number,z1:number,z2:number,y1:number,y2:number,topScale=.74,zInset=.3){
 const h=w/2,q=h*topScale;
 return wedge(g,[-h,y1,z1,h,y1,z1,h,y1,z2,-h,y1,z2,-q,y2,z1+zInset,q,y2,z1+zInset,q,y2,z2-zInset,-q,y2,z2-zInset],m);
}
export type VehicleArt={mesh:T.Group;wheels:T.Group[];rotor?:T.Group;body?:T.Group};
export function vehicleModel(kind:VehicleKind):VehicleArt{
 const g=new T.Group(), wheels:T.Group[]=[];
 const hue:Record<VehicleKind,number>={sports:0xff7348,patrol:0x86c8ed,bike:0xd047fa,helicopter:0x71e4c3,boat:0xf5e8b9},paint=material(hue[kind],.44,.32);
 if(kind==="helicopter"){
 const cabin=p(g,new T.SphereGeometry(1,18,12),paint,0,1.22,.08);cabin.scale.set(.92,.8,1.58);
 const windshield=p(g,new T.SphereGeometry(1,16,9),glass,0,1.39,-.53);windshield.scale.set(.78,.6,1.16);
 box(g,.22,.38,3.25,paint,0,1.28,1.82);
 box(g,.14,.94,.35,paint,0,1.67,3.37);
 box(g,.24,.3,.24,chrome,0,2.09,0);
 for(const x of [-.82,.82]){box(g,.12,.13,2.96,black,x,.13,0);for(const z of [-.8,.85]){const leg=box(g,.1,.83,.11,chrome,x*.85,.53,z);leg.rotation.z=(x>0?1:-1)*.32;}}
 const r=new T.Group();r.position.y=2.36;g.add(r);box(r,.18,.07,7.45,black);box(r,7.45,.07,.18,black);
 box(g,.17,.62,.57,rear,0,1.55,3.4);return {mesh:g,wheels,rotor:r};
 }
 if(kind==="boat"){
 shell(g,paint,2.3,-2.85,2.33,.02,.54,1.03,.2);
 const bow=p(g,new T.ConeGeometry(1.21,1.83,4),paint,0,.32,-2.72);bow.rotation.x=-Math.PI/2;bow.scale.y=.87;
 box(g,1.88,.14,3.05,black,0,.58,.08);box(g,1.1,.68,.18,glass,0,.94,-.75);box(g,1.4,.16,.63,chrome,0,.72,.91);
 box(g,.59,.94,.58,black,0,.68,2.39);return {mesh:g,wheels};
 }
 if(kind==="bike"){
 for(const z of [-.89,.89])wheels.push(wheel(g,0,.4,z,.39));
 shell(g,paint,.44,-.45,.58,.55,.92,.68,.09);box(g,.39,.14,.55,black,0,.95,.26);box(g,.66,.055,.085,chrome,0,1.17,-.64);
 box(g,.15,.75,.13,chrome,0,.73,-.75).rotation.x=-.22;box(g,.24,.16,.10,front,0,.97,-.77);box(g,.2,.07,.1,rear,0,.87,.83);
 return {mesh:g,wheels};
 }
 const body=new T.Group();g.add(body);
 shell(body,paint,1.93,-2.45,2.24,.39,.91,.95,.31);
 shell(body,glass,1.68,-1.05,1.34,.92,1.56,.79,.39);
 box(body,1.28,.065,.97,paint,0,1.56,.13);
 box(body,1.63,.15,.1,black,0,.5,-2.44);box(body,1.65,.13,.16,black,0,.43,2.2);
 for(const x of [-.69,.69]){
 box(body,.39,.15,.079,front,x,.73,-2.405);box(body,.39,.13,.09,rear,x,.74,2.22);
 box(body,.18,.16,.3,paint,x*1.28,1.12,-.55);
 for(const z of [-1.48,1.25])wheels.push(wheel(g,x*1.37,.37,z,.37));
 }
 if(kind==="patrol"){box(body,.91,.104,.22,black,0,1.64,.1);box(body,.37,.105,.21,rear,-.25,1.69,.1);box(body,.37,.105,.21,new T.MeshBasicMaterial({color:0x4493ff}),.25,1.69,.1);}
 else {box(body,1.65,.1,.32,paint,0,1.11,1.86);for(const x of [-.55,.55])box(body,.08,.25,.1,black,x,1.02,1.89);box(body,.14,.013,4.2,chrome,0,.91,-.08);}
 return {mesh:g,wheels,body};
}
export type PersonArt={mesh:T.Group;legs:[T.Group,T.Group];arms:[T.Group,T.Group]};
export function personModel(index:number):PersonArt{
 const g=new T.Group(), cloth=material(index===0?0xdc775e:0x33a6bb), pants=material(index===0?0x344a61:0x293641), skin=material(index===0?0xa86748:0xbe8b67), hair=material(index===0?0x241e26:0x463225);
 const body=p(g,new T.CapsuleGeometry(.245,.34,5,12),cloth,0,1.15,0);body.scale.z=.65;
 box(g,.35,.11,.24,pants,0,.78,0);
 const head=p(g,new T.SphereGeometry(.165,12,10),skin,0,1.72,-.023);head.scale.set(.87,1.12,.9);
 p(g,new T.SphereGeometry(.165,12,8,0,Math.PI*2,0,1.63),hair,0,1.75,.002);
 if(index===0)p(g,new T.CapsuleGeometry(.10,.22,4,9),hair,0,1.56,.1).rotation.x=-.16;
 else {box(g,.3,.047,.27,cloth,0,1.82,-.055);box(g,.24,.024,.18,cloth,0,1.82,-.23);}
 const legs:PersonArt["legs"]=[new T.Group(),new T.Group()],arms:PersonArt["arms"]=[new T.Group(),new T.Group()];
 for(let i=0;i<2;i++){
  const a=arms[i],l=legs[i],side=i?1:-1;
  a.position.set(side*.26,1.4,0);l.position.set(side*.124,.77,0);g.add(a,l);
  p(a,new T.CapsuleGeometry(.073,.2,4,8),cloth,0,-.138,0);
  p(a,new T.CapsuleGeometry(.062,.16,4,8),skin,0,-.345,0);
  p(l,new T.CapsuleGeometry(.087,.43,4,9),pants,0,-.327,0);
  box(l,.18,.115,.28,black,0,-.685,-.047);
 }
 box(g,.29,.26,.10,black,0,1.13,.173);
 return {mesh:g,arms,legs};
}
