import {distance,type Vec} from "./contract";

export const campaign = [
 {name:"Harbor Lights",reward:220,seconds:0,stops:[
  {label:"Nia · harbor electrician",x:24,z:60,action:"Talk to Nia",line:"The waterfront lights are due for a check. Test the two amber posts and tell Sol they're working."},
  {label:"Boardwalk light",x:11,z:57,action:"Test the boardwalk light",line:"Boardwalk light is working. One more by the quay."},
  {label:"Quay light",x:11,z:38,action:"Test the quay light",line:"Both lights are working. Sol is waiting across the promenade."},
  {label:"Sol · harbor steward",x:29,z:38,action:"Report to Sol",line:"That's the evening lights sorted. Here's your pay."},
 ]},
 {name:"Last Call Courier",reward:360,seconds:65,stops:[
  {label:"Sol · harbor steward",x:29,z:38,action:"Accept the timed delivery",line:"Take the ferry timetable to both noticeboards, then check in with Nia. You've got 65 seconds."},
  {label:"Market noticeboard",x:61,z:56,action:"Post the timetable",line:"Market copy posted. The pier still needs one."},
  {label:"Pier noticeboard",x:82,z:61,action:"Post the pier copy",line:"Both copies posted. Back to Nia with the receipt."},
  {label:"Nia · harbor electrician",x:24,z:60,action:"Hand Nia the receipt",line:"That's the last ferry covered. Nice work."},
 ]},
] as const;
export const interactionRadius=4.2;
export type CampaignState={job:number;stop:number;left:number};
export const startCampaign=():CampaignState=>({job:0,stop:0,left:0});
export const currentJob=(s:CampaignState)=>(campaign as readonly (typeof campaign[number])[])[s.job];
export const currentStop=(s:CampaignState)=>currentJob(s)?.stops[s.stop];
export const canTalk=(p:Vec,point:Vec)=>distance(p,point)<=interactionRadius&&Math.abs(p.y-point.y)<2.2;

export function progressCampaign(s:CampaignState){
 const job=currentJob(s),stop=currentStop(s);
 if(!job||!stop)return {state:s,line:"",reward:0};
 if(s.stop+1>=job.stops.length)return {
  state:{job:s.job+1,stop:0,left:0},line:stop.line,reward:job.reward,
 };
 return {state:{job:s.job,stop:s.stop+1,left:s.stop===0?job.seconds:s.left},line:stop.line,reward:0};
}
export function stepCampaign(s:CampaignState,dt:number){
 if(s.left<=0||!Number.isFinite(dt)||dt<=0)return {state:s,expired:false};
 const left=Math.max(0,s.left-dt);
 return {state:left>0?{...s,left}:{...s,stop:0,left:0},expired:left===0};
}
