// Frozen 0.3 offline corpus from tools/prompts.mjs. No provider imports.
import {quality} from './quality.mjs'
import {buildMissions,missionIds} from '../public/missions.mjs'
import {verifyProgram} from '../public/game-program.mjs'
import {suitableText} from '../game-spec.mjs'
import {assess} from './assessment.mjs'
import assert from 'node:assert/strict'
const ideas=[
  'Открой пиццерию. Готовь заказы и получай монеты',
  'Я курьер. Развези три посылки в нужном порядке',
  'Футбол на Луне. Закати мяч в ворота мимо робота',
  'Маяк гаснет. Чини его и подзаряжай батарею',
  'Построй город за аренду с домов и засели три домика',
  'Огромная курица гонится за мной. Спрячься в домике',
  'Сыграй мелодию, наступая на цветные плиты по порядку',
  'Помоги дракону найти яйца и уйти от лавы',
  'Выращивай тыквы, поливай их и продавай',
  'Паркуй такси в подсвеченных квадратах до заката',
  'Найди друзей и отведи их к ракете',
  'Управляй кафе с роботом, которому надо менять батарейки',
  'Наполни аквариум. Следи за уровнем воды',
  'Строй мост по частям и доберись до башни',
  'Обменяй две ракушки на ключ и открой ворота',
  'Пройди лабиринт. Каждую пятую секунду двери меняются',
  'Зажги фонари движением и не погаси свет второй раз',
  'Открой питомник. Выведи зверят гулять и покорми их',
  'Почини три солнечные панели, обходя движущиеся камни',
  'Такси везёт меня на концерт. Переключай светофоры',
]
const inspect=process.argv.includes('--quality')
const stats={...(inspect?{issues:{},probes:{}}:{}),single:0,pair:0,triple:0,review:0,maxFrames:0,failedTactics:{}}
async function check(group,kind,difficulty='hard'){
  const prompt=group.join('. ')
  assert.deepEqual(missionIds(prompt),group.flatMap(idea=>missionIds(idea)),prompt)
  const game=buildMissions(prompt,null,difficulty)
  const {frames}=verifyProgram(game.program,suitableText)
  const report=await (inspect?quality:assess)(game)
  if(inspect){
    if(report.issues.includes('PRESS_OPTIONAL')){
      const no={...game.program,test:game.program.test.map(s=>({...s,press:false}))}
      const verified=verifyProgram(no,suitableText)
      if(process.argv.includes('--details'))console.log(JSON.stringify({prompt,kind,difficulty,
        missions:missionIds(prompt),seed:game.world.seed,presses:report.metrics.presses,frames:verified.frames}))
    }
    for(const issue of report.issues)stats.issues[issue]=(stats.issues[issue]??0)+1
    for(const run of report.probes){
      const k=run.tactic+'_'+run.outcome
      stats.probes[k]=(stats.probes[k]??0)+1
    }
  }
  assert.equal(report.runs[0]?.outcome,'win',prompt)
  assert.equal(report.runs[0].frames,frames,prompt)
  stats[kind]++
  stats.maxFrames=Math.max(stats.maxFrames,frames)
  if(report.status==='review')stats.review++
  for(const {tactic,outcome} of report.runs)if(outcome!=='win')
    stats.failedTactics[tactic]=(stats.failedTactics[tactic]||0)+1
}
for(const a of ideas){
  for(const difficulty of ['easy','normal','hard'])await check([a],'single',difficulty)
  for(const b of ideas)if(b!==a){
    await check([a,b],'pair')
    if(process.argv.includes('--triples'))
      for(const c of ideas)if(c!==a&&c!==b)await check([a,b,c],'triple')
  }
}
console.log(JSON.stringify(stats))
