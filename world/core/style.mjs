// Hints describe recent play, never a permanent classification.
export function observe(s,c){
  const p=s.profile
  p.signals??=[]
  if(c.op==='move'||c.op==='choose'||c.op==='sample'){
    const x=c.op==='sample'?s.samples.at(-1):null
    p.signals.push({fast:!!x&&x.cleared&&!x.errors&&!x.falls&&x.ratio<=.75,
      sample:!!x,slow:!!x&&x.ratio>1.3,help:c.op==='choose'&&c.choice==='help',
      explore:c.op==='choose'&&c.choice==='explore',zone:c.op==='move'?s.chapter+'-'+s.place:null})
    p.signals=p.signals.slice(-32)
  }
  const count=k=>p.signals.filter(a=>a[k]).length
  const zones=new Set(p.signals.map(a=>a.zone).filter(Boolean)).size
  const measured=count('sample')
  const scores={social:count('help')*3,explorer:count('explore')*3+Math.min(2,Math.floor(zones/4)),
    quick:count('fast'),deliberate:count('slow')}
  const [[top,value],[,second]]=Object.entries(scores).sort((a,b)=>b[1]-a[1])
  const kind=value>=3&&value>second?top:'mixed'
  const hints={quick:'short',deliberate:'step-by-step',social:'companion',explorer:'landmarks',mixed:'standard'}
  p.playStyle={kind,measured,zones,scores,hintMode:hints[kind]}
  if(c.op==='sample'&&s.offer){
    s.offer.hintMode=hints[kind]
    if(kind==='deliberate'&&s.offer.area)s.offer.hintAfter=Math.min(5,s.offer.hintAfter)
  }
}
