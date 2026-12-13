import {levels,check,at,id} from './common.mjs'
export function record(s,{falls,errors,seconds,cleared,segment}){
  check(segment===undefined||id(segment),'INVALID_EVENT')
  check([falls,errors,seconds].every(Number.isInteger)&&falls>=0&&errors>=0&&falls<=100&&errors<=100&&seconds>0&&seconds<=7200&&typeof cleared==='boolean')
  const ratio=seconds/at(s,s.place).seconds
  const samples=s.samples
  samples.push({...(segment?{segment}:{}),area:s.place,falls,errors,seconds,ratio,cleared})
  if(samples.length>12)samples.shift()
  const score=x=>2*x.falls+x.errors+Math.max(0,x.ratio-1)*2+(x.cleared?0:1)
  const totals=new Map()
  for(const x of samples){
    const key=x.segment??x.area
    totals.set(key,(totals.get(key)||0)+score(x))
  }
  const [area,load]=[...totals].sort((a,b)=>b[1]-a[1])[0]
  s.hotspot=load>=3?area:null
  const local=samples.filter(x=>x.area===s.place&&x.segment===segment).slice(-3)
  const struggling=local.reduce((n,x)=>n+score(x),0)>=6&&score(samples.at(-1))>=1
  const fast=local.length>=3&&local.every(x=>x.cleared&&!x.errors&&!x.falls&&x.ratio<=.75)
  const index=levels.indexOf((segment&&s.segmentSettings?.[segment]?.difficulty)??s.difficulty)+(struggling?-1:fast?1:0)
  const target=levels[index]
  s.offer=target&&(struggling||fast)?{...(segment?{segment}:{}),
    difficulty:target,area:struggling?s.place:null,
    reason:struggling?'Нужна помощь на этом участке?':'Хочешь задание посложнее?',
    ...[{hintAfter:6,timeFactor:1.35,checkpoints:true},{hintAfter:12,timeFactor:1,checkpoints:true},{hintAfter:20,timeFactor:.9,checkpoints:false}][index]
  }:null
}
export function decide(s,accept){
  check(s.offer&&typeof accept==='boolean','NO_OFFER')
  if(accept){
    s.settings=s.offer
    if(!s.offer.segment)s.difficulty=s.offer.difficulty
    else check(Object.hasOwn(s.segmentSettings??{},s.offer.segment)||Object.keys(s.segmentSettings??{}).length<128,'TOO_LARGE')
  }
  s.samples=s.samples.filter(x=>x.segment!==s.offer.segment);s.hotspot=null;s.offer=null
}
