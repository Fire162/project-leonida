import * as T from "three";
import type { Plot } from "../contract";

export const signalColors=[0x51e8d0,0xff806c,0xffce62] as const;
export const signalNames=["TEAL","CORAL","GOLD"] as const;
export const stationX=[-4.65,0,4.65] as const;
const palette=[0xeabf9e,0x9ebebc,0xd5cef1,0xe7d392,0xc4d8d9,0xe3a5ab] as const;
const boxGeometry=new T.BoxGeometry(1,1,1), cylinder=new T.CylinderGeometry(1,1,1,12), sph=new T.IcosahedronGeometry(1,1);
const mats=new Map<string,T.MeshStandardMaterial>();
function mat(color:number,metalness=0,emissive=0,transparent=0){
  const key=[color,metalness,emissive,transparent].join(":");
  let m=mats.get(key);
  if(!m){m=new T.MeshStandardMaterial({color,metalness,roughness:.68,emissive,emissiveIntensity:emissive?.72:0,
    transparent:transparent>0,opacity:transparent||1});mats.set(key,m);}
  return m;
}
function mesh(g:T.BufferGeometry,p:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material){
  const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(w,h,d);p.add(o);return o;
}
function box(p:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,color:number,emit=0,metal=0){
  return mesh(boxGeometry,p,x,y,z,w,h,d,mat(color,metal,emit));
}
function column(p:T.Object3D,x:number,y:number,z:number,r:number,h:number,color:number){
  return mesh(cylinder,p,x,y,z,r,h,r,mat(color));
}
export function textSign(text:string,theme:"dark"|"light"="dark",w=4.4,h=1.1){
  const group=new T.Group();
  if(typeof document==="undefined")return group;
  const c=document.createElement("canvas");c.width=768;c.height=192;
  const g=c.getContext("2d");
  if(!g)return group;
  g.beginPath();g.roundRect(4,4,760,184,28);g.fillStyle=theme==="dark"?"#102627":"#f2ebd7";g.fill();
  g.strokeStyle=theme==="dark"?"#70e3cd":"#bda482";g.lineWidth=6;g.stroke();
  g.fillStyle=theme==="dark"?"#e6fff8":"#263a39";g.font="700 43px system-ui";g.textAlign="center";
  g.textBaseline="middle";g.fillText(text.toUpperCase(),384,100,665);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const sign=new T.Sprite(new T.SpriteMaterial({map,toneMapped:false}));
  sign.scale.set(w,h,1);group.add(sign);
  return group;
}
function palm(p:T.Object3D,x:number,z:number,scale:number){
  const tree=new T.Group();tree.position.set(x,0,z);tree.scale.setScalar(scale);p.add(tree);
  column(tree,0,1.38,0,.11,2.8,0x91644d);
  for(let j=0;j<6;j++){
    const branch=box(tree,0,2.73,0,.27,.08,1.65,j%2===0?0x418363:0x59a375);
    branch.rotation.y=j*Math.PI/3;branch.rotation.x=.19;
    branch.position.x=Math.sin(branch.rotation.y)*.57;branch.position.z=Math.cos(branch.rotation.y)*.57;
  }
}
export function facade(plot:Plot,base:number,index:number){
  const root=new T.Group();root.name="Exterior: "+plot.name;root.position.set(plot.x,base,plot.z);root.rotation.y=plot.rotation??0;
  const loft=plot.id==="marina-safehouse";
  const wall=loft?0xcbbda6:palette[index%palette.length], flat=plot.style!=="villa",shop=plot.style==="shop";
  box(root,0,.05,-7,13.35,.12,12.1,0xc3b7a1);
  box(root,0,1.85,-7,13,3.7,10.95,wall);
  box(root,0,3.70,-7,13.55,.28,11.45,flat?0x283849:0xe5e1d8);
  if(!flat) {
    const roof=new T.Mesh(new T.CylinderGeometry(0,1,1,4),mat(0x644d4c));
    roof.position.set(0,4.35,-7);roof.rotation.y=Math.PI/4;roof.scale.set(9.45,1.35,8.15);root.add(roof);
  }
  for(const x of [-3.95,3.95]){
    const span=shop?3.3:2.25;
    box(root,x,2.14,-1.502,span+.2,1.71,.115,0xeee2cb);
    box(root,x,2.14,-1.432,span,1.52,.11,0x33566f,0x142532,.22);
    box(root,x,2.14,-1.34,.065,1.58,.055,0x9bb8b8);
    box(root,x,2.14,-1.305,span,.065,.05,0x9bb8b8);
    box(root,x,1.20,-1.36,span+.25,.11,.32,0xf0e3ce);
  }
  box(root,0,1.29,-1.39,2.31,2.51,.2,0xe5dacf);
  box(root,0,1.24,-1.26,2.06,2.35,.15,shop?0x235964:0x32475a);
  box(root,0,1.54,-1.168,1.64,.92,.05,0x527c81);
  box(root,0,1.54,-1.128,.075,.94,.045,0x93adb9);
  if(loft){
    for(let i=0;i<13;i++){
      const y=.18+i*.263;
      for(const side of [-1,1]){
        if(y<1.15||y>3.04)box(root,side*3.9,y,-1.505,4.98,.026,.028,0x9e9586);
        else {
          box(root,side*1.91,y,-1.505,1.38,.026,.028,0x9e9586);
          box(root,side*5.79,y,-1.505,1.23,.026,.028,0x9e9586);
        }
      }
    }
    for(const x of [-3.95,3.95]){
      box(root,x,1.20,-1.07,1.79,.15,.40,0x785549);
      for(let i=0;i<5;i++)box(root,x-.68+i*.34,1.36,-1.07,.28,.16+(i%3)*.07,.19,0x67875c);
    }
    box(root,.63,1.04,-1.096,.22,.053,.126,0xc49a64);
    box(root,0,.055,.06,3.45,.11,.86,0xb29d80);
  }
  box(root,0,.10,-.79,3.05,.2,.87,0xe6d7be);
  const canopyColor=shop?0xea6f58:0x5b7e76;
  box(root,0,3.07,-.54,5.75,.22,1.95,canopyColor);
  box(root,0,2.90,.34,5.75,.26,.15,canopyColor);
  for(const x of [-2.72,2.72]) {
    column(root,x,1.5,.31,.07,2.9,0xe8e0cc);
    box(root,x,2.46,-1.28,.23,.35,.23,0xf3c875,0xb46c22);
  }
  palm(root,-5.4,-.53,1.17);palm(root,5.85,-.58,.92);
  const sign=textSign(plot.name,"dark",shop?6:5.2,1.28);sign.position.set(0,3.99,-.83);root.add(sign);
  const markerRoot=new T.Group();markerRoot.position.set(0,.08,1.5);root.add(markerRoot);
  const ring=new T.Mesh(new T.RingGeometry(1.06,1.2,36),new T.MeshBasicMaterial({color:0x72efd1,transparent:true,opacity:.64,side:T.DoubleSide}));
  ring.rotation.x=-Math.PI/2;markerRoot.add(ring);
  return {root,markerRoot};
}
function leggedTable(p:T.Object3D,x:number,z:number,w:number,l:number,h:number,color:number){
  box(p,x,h,z,w,.14,l,color);
  for(const sx of [-1,1])for(const sz of [-1,1])
    box(p,x+sx*w*.39,h*.50,z+sz*l*.38,.12,h,.13,0x644c3c);
}
function stool(p:T.Object3D,x:number,z:number,color:number){
  column(p,x,.75,z,.35,.13,color);column(p,x,.35,z,.055,.69,0xab9176);
  column(p,x,.09,z,.28,.12,0x543f33);
}
function plant(p:T.Object3D,x:number,z:number){
  column(p,x,.32,z,.3,.64,0xa88470);
  const leaves=[[0,.98,0],[-.22,.98,.1],[.24,1.11,.08],[0,1.26,-.18]];
  for(const [dx,y,dz] of leaves){
    mesh(sph,p,x+dx,y,z+dz,.22,.34,.23,mat(y>1.1?0x589a67:0x477b58));
  }
}
function sofa(p:T.Object3D,x:number,z:number,color:number){
  box(p,x,.34,z,2.8,.44,1.05,color); box(p,x,.66,z-.48,2.95,.92,.24,color);
  for(const dx of [-1.32,1.32]) box(p,x+dx,.62,z,.24,.54,1.09,color);
  for(const dx of [-.62,.62])box(p,x+dx,.63,z,1.19,.15,.91,0xe7dbbd);
}
export function room(plot:Plot,x:number,z:number){
  const g=new T.Group();g.name="Walk-in room: "+plot.name;g.position.set(x,0,z);
  const shop=plot.style==="shop", villa=plot.style==="villa";
  const theme=shop?0x203b48:villa?0x303550:0x254744;
  box(g,0,-.13,0,15,.24,15,0x9a7860);
  for(let i=0;i<14;i++)box(g,i-6.5,.016,0,.97,.035,14.5,i%3===0?0xbb997c:0xc3a888);
  box(g,0,.043,.75,9.7,.022,8.8,theme);
  box(g,0,1.63,-7.4,15,3.35,.27,theme);
  // Side wings frame the room, the camera-facing side stays open like a cutaway.
  box(g,-7.36,1.65,-.7,.24,3.35,13.45,theme);
  box(g,7.36,1.65,-.7,.24,3.35,13.45,theme);
  box(g,0,.15,-7.21,14.7,.3,.1,0xd6c19e);
  for(const xx of [-7.16,7.16])box(g,xx,.13,-.7,.1,.26,13.2,0xd6c19e);
  box(g,0,2.91,-7.19,14.12,.09,.04,0xf4bd75,0xe2a950);
  const heading=textSign(plot.name,"light",7.9,1.85);heading.position.set(0,3.21,-7.15);g.add(heading);
  const backlight=new T.AmbientLight(0xbbd4eb,1.02);g.add(backlight);
  const lamp=new T.PointLight(0xffdcad,75,24,1.4);lamp.position.set(0,5,.5);g.add(lamp);
  const lamp2=new T.PointLight(0x90dbfa,36,15,1.4);lamp2.position.set(4.8,3.2,-3);g.add(lamp2);
  if(shop){
    leggedTable(g,-5.3,1.4,2.1,4.5,1.13,0x7e9d95);
    for(let i=0;i<6;i++)column(g,-5.62,1.29,i*.55-.02,.13,.21,i%2===0?0xf2a276:0x5fb6a8);
    for(let i=0;i<3;i++)stool(g,-3.85,i*1.18-.1,0xd78765);
    leggedTable(g,5,2.8,2.4,2,1.03,0xc89866);
    const menu=textSign("OPEN • COASTAL STUDIO","dark",4.2,1);
    menu.position.set(-5.3,2.8,1.2);g.add(menu);
    box(g,5.58,1.42,.19,2,.52,1.05,0x3a5365);
  }else{
    const lounge=new T.Group();lounge.position.set(-5,.02,1.7);lounge.rotation.y=Math.PI/2;g.add(lounge);
    sofa(lounge,0,0,villa?0xd99485:0x7eae9e);leggedTable(lounge,0,1.77,1.43,.91,.51,0xbb9473);
    leggedTable(g,5,1.2,2.15,2.6,.95,0xd2aa72);
    for(const a of [-1,1])stool(g,5.03,1.2+a*1.77,villa?0xb390b3:0xd78262);
    for(const xx of [5,-5]){
      box(g,xx,2.10,-7.21,1.8,1.29,.11,0xe2c596);
      box(g,xx,2.10,-7.13,1.61,1.10,.04,xx<0?0xc98876:0x7fa096);
      box(g,xx,1.94,-7.10,1.5,.34,.034,0xd4ae8e);
    }
  }
  plant(g,-6.25,4.9);plant(g,6.25,5);
  const signals=signalColors.map((color,i)=>{
    const o=new T.Group();o.position.set(stationX[i],0,-4.9);g.add(o);
    box(o,0,.48,0,1.3,.95,1.05,0x223344);
    box(o,0,.98,0,1.44,.11,1.2,0x436075);
    const jewel=mesh(sph,o,0,1.37,0,.33,.42,.33,mat(color,.15,color));
    const sign=textSign(signalNames[i],"dark",2.12,.62);sign.position.set(0,1.99,0);o.add(sign);
    return jewel;
  });
  const exit=new T.Group();exit.position.set(0,0,5.8);g.add(exit);
  for(const q of [-1,1])box(exit,q*1.13,1.22,0,.13,2.48,.13,0x82d7bd,0x2d796f);
  box(exit,0,2.46,0,2.38,.13,.14,0x82d7bd,0x2d796f);
  const out=textSign("EXIT TO STREET","dark",3.4,.82);out.position.set(0,2.95,.02);exit.add(out);
  const prize=new T.Group();prize.position.set(0,0,-1.62);g.add(prize);
  column(prize,0,.44,0,.58,.87,0xa9825c);
  const gem=mesh(sph,prize,0,1.18,0,.43,.65,.43,mat(0xffef9c,.15,0xe69d37));
  const label=textSign("JOB COMPLETE • COLLECT","dark",4.05,.85);label.position.set(0,2.08,0);prize.add(label);
  return {g,signals,prize,gem};
}

export function disposeInteriors(group:T.Group){
  const textures=new Set<T.Texture>();
  group.traverse(o=>{
    if(o instanceof T.Sprite){if(o.material.map)textures.add(o.material.map);o.material.dispose();}
    if(o instanceof T.Mesh){
      if(o.geometry!==boxGeometry&&o.geometry!==cylinder&&o.geometry!==sph)o.geometry.dispose();
      if(o.material instanceof T.MeshBasicMaterial)o.material.dispose();
    }
  });
  for(const t of textures)t.dispose();
  for(const m of mats.values())m.dispose();
  mats.clear();
}
