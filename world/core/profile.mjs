import {levels} from './common.mjs'
export function initialize(s){
  s.profile??={runs:[],finished:0,skill:null}
  s.attempt??={samples:0,falls:0,errors:0,seconds:0,total:0,cleared:0}
}
export function learn(s){
  const x=s.samples.at(-1),a=s.attempt
  a.samples++
  for(const k of ['falls','errors','seconds'])a[k]+=x[k]
  a.cleared+=Number(x.cleared)
  a.total+=Math.max(0,100-15*x.falls-8*x.errors-30*Number(!x.cleared)-Math.max(0,x.ratio-1)*25)
  if(x.segment!==undefined)return
  const p=s.profile
  if(p.runs.length<2)return
  // History can delay a promotion, never suppress help on repeated failures.
  if(s.offer&&levels.indexOf(s.offer.difficulty)>levels.indexOf(s.difficulty)&&p.skill<65&&a.samples<5)s.offer=null
  const cost=x.falls*2+x.errors+Math.max(0,x.ratio-1)*2
  if(!s.offer&&p.skill<50&&cost>=3&&s.difficulty!=='easy'){
    const normal=s.difficulty==='hard'
    s.offer={difficulty:normal?'normal':'easy',area:s.place,reason:'В прошлых главах было непросто. Добавить подсказки?',hintAfter:normal?12:6,timeFactor:normal?1:1.35,checkpoints:true}
  }
}
export function finishRun(s){
  const p=s.profile,a=s.attempt
  p.finished++
  if(!a.samples)return
  const {total,...metrics}=a
  p.runs.push({...metrics,chapter:s.chapter,score:Math.round(total/a.samples),difficulty:s.difficulty})
  p.runs=p.runs.slice(-8)
  const weights=p.runs.reduce((sum,_,i)=>sum+i+1,0)
  p.skill=Math.round(p.runs.reduce((sum,r,i)=>sum+r.score*(i+1),0)/weights)
  p.trend=p.runs.length>1?p.runs.at(-1).score-p.runs.at(-2).score:null
}
