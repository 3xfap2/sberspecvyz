// Frozen 0.3 offline corpus from tools/prompts.mjs. No provider imports.
import {createWriteStream} from 'node:fs'
import {buildMissions,missionIds} from '../public/missions.mjs'
import {verifyProgram} from '../public/game-program.mjs'
import {suitableText} from '../game-spec.mjs'
import {simulate} from './assessment.mjs'
import {recovery} from './recovery.mjs'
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
const output=process.argv.includes('--file')?createWriteStream('recovery.jsonl',{flags:'wx'}):process.stdout
const summary={games:0,flagged:0,reasons:{},back:{},extra:{},retry:{}}
const count=(obj,key)=>obj[key]=(obj[key]??0)+1
async function check(group,difficulty='hard'){
  const prompt=group.join('. ')
  const game=buildMissions(prompt,null,difficulty)
  const {frames}=verifyProgram(game.program,suitableText)
  summary.games++
  const result=await simulate(game.program,'detour')
  if(result.outcome==='win')return
  const report=await recovery(game)
  const [reference,detour,back,extra,retry]=report.runs
  assert.deepEqual(detour,result)
  assert.equal(reference.frames,frames)
  assert.equal(reference.outcome,'win')
  const why=detour.reason||detour.outcome
  summary.flagged++
  count(summary.reasons,why)
  for(const [name,r] of Object.entries({back,extra,retry}))count(summary[name],r.outcome)
  output.write(JSON.stringify({prompt,difficulty,missions:missionIds(prompt),seed:game.world.seed,...report})+'\n')
}
for(const a of ideas){
  for(const difficulty of ['easy','normal','hard'])await check([a],difficulty)
  for(const b of ideas)if(b!==a){
    await check([a,b])
    if(process.argv.includes('--triples'))
      for(const c of ideas)if(c!==a&&c!==b)await check([a,b,c])
  }
}
if(output!==process.stdout)output.end()
console.log(JSON.stringify(summary))
