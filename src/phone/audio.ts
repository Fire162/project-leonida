import type { State } from "../contract";
export function createAudio(){
 let a:AudioContext|undefined;let engine:OscillatorNode|undefined;let motor:GainNode|undefined;
 let surf:GainNode|undefined,surfTone:BiquadFilterNode|undefined;
 let marker:OscillatorNode|undefined,markerGain:GainNode|undefined,markerPan:StereoPannerNode|undefined;
 let enabled=false,station=0,nextNote=0,beat=0;
 function init(){
   if(!a){
     a=new AudioContext();
     engine=a.createOscillator();engine.type="triangle";engine.frequency.value=41;
     motor=a.createGain();motor.gain.value=0;
     const low=a.createBiquadFilter();low.type="lowpass";low.frequency.value=340;
     engine.connect(low).connect(motor).connect(a.destination);engine.start();
     const ambient=a.createBuffer(1,a.sampleRate*2,a.sampleRate), data=ambient.getChannelData(0);let seed=1379, previous=0;
     for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;previous=.51*previous+.49*(seed/2147483648-1);data[i]=previous;}
     const wash=a.createBufferSource();wash.buffer=ambient;wash.loop=true;
     surf=a.createGain();surf.gain.value=0;surfTone=a.createBiquadFilter();surfTone.type="lowpass";surfTone.frequency.value=620;
     wash.connect(surfTone).connect(surf).connect(a.destination);wash.start();
     marker=a.createOscillator();marker.type="sine";marker.frequency.value=245;
     markerGain=a.createGain();markerGain.gain.value=0;markerPan=a.createStereoPanner();
     marker.connect(markerGain).connect(markerPan).connect(a.destination);marker.start();
   }
   void a.resume().catch(()=>{});
 }
 function tone(hz:number,t:number=.12,delay=0,gain=.045,style:OscillatorType="sine"){
   if(!a||!enabled)return;
   const when=a.currentTime+delay;
   const o=a.createOscillator(), g=a.createGain();o.type=style;o.frequency.value=hz;
   g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(gain,when+.018);
   g.gain.exponentialRampToValueAtTime(.0001,when+t);
   o.connect(g).connect(a.destination);o.start(when);o.stop(when+t+.03);
 }
 const stations=[[],[55,0,110,138.59,73.42,0,146.83,164.81,61.74,0,123.47,138.59,49,0,98,123.47],
  [261.63,0,329.63,392,294,329.63,0,349.23,293.66,0,369.99,440,329.63,293.66,0,246.94]];
 return {
  toggle(){enabled=!enabled; if(enabled){try{init();tone(420,.12);tone(630,.16,.085);}catch{enabled=false;}} return enabled;},
  cycle(){station=(station+1)%3;nextNote=0;beat=0;return ["off","Afterglow","Pier FM"][station];},
  update(s:State){
   if(!a||!engine||!motor||!surf||!surfTone||!marker||!markerGain||!markerPan)return;
   const t=a.currentTime;
   engine.frequency.setTargetAtTime(42+Math.min(180,Math.abs(s.speed)*2.6),t,.12);
   motor.gain.setTargetAtTime(enabled && s.vehicle ? .020 : 0,t,.15);
   const near=Math.max(0,1-Math.abs(s.position.x-395)/300), wet=s.weather==="rain"||s.weather==="storm";
   surfTone.frequency.setTargetAtTime(wet?1200:390+150*Math.sin(t*.65),t,.3);
   surf.gain.setTargetAtTime(enabled&&!s.interior?(wet ? .033 : near*.074*(.65+.35*Math.sin(t*.73))):0,t,.4);
   let distance=160,pan=0;
   for(const p of s.actors){
     if(p.kind!=="warden"||!s.wanted)continue;
     const x=p.position.x-s.position.x,z=p.position.z-s.position.z,d=Math.hypot(x,z);
     if(d<distance){distance=d;pan=(x*Math.cos(s.heading)-z*Math.sin(s.heading))/Math.max(1,d);}
   }
   marker.frequency.setTargetAtTime(250+45*Math.sin(t*3.3),t,.08);
   markerGain.gain.setTargetAtTime(enabled&&!s.interior?(1-distance/160)*.014:0,t,.25);
   markerPan.pan.setTargetAtTime(Math.max(-1,Math.min(1,pan)),t,.2);
   if(enabled&&station&&s.vehicle&&t>=nextNote){
     const notes=stations[station], n=notes[(beat++)%notes.length];
     if(n)tone(n,station===1 ? .29 : .21,0,.033,station===1?"triangle":"sine");
     nextNote=t+(station===1 ? .27 : .23);
   }
  },
  ping(){tone(540,.13);tone(800,.17,.08);},
  dispose(){if(a)void a.close().catch(()=>{});}
 };
}
