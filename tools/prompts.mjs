import { ledger, paidScope, bindPayment, completePayment } from '../payments.mjs';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import { buildMissions, missionIds } from '../public/missions.mjs';
import { parseGame } from '../game-spec.mjs';
import { randomInt } from 'node:crypto';
import { suitableText } from '../game-spec.mjs';
import { writeGame } from '../forge.mjs';
import { providers } from '../providers.mjs';
import { verifyProgram } from '../public/game-program.mjs';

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
];
const places=['В снежной деревне','Ночью в городе','На далёкой планете','В волшебном лесу','На острове в океане','В горах на закате'];
const cases=ideas.flatMap((idea,i)=>places.map((place,j)=>({prompt:place+'. '+idea+'.',difficulty:['easy','normal','hard'][(i+j)%3]})));
if(cases.length!==new Set(cases.map(p=>p.prompt)).size||cases.some(p=>!suitableText(p.prompt,300)))throw Error('Проверь корпус');
if(process.argv.includes('--offline')){
  const report={games:0,programs:new Set(),seeds:new Set(),steps:0};
  const ids=ideas.map(idea=>missionIds(idea).join());
  if(new Set(ids).size!==ideas.length||ids.some(id=>!id||id.includes(',')))throw Error('Нужны разные одиночные задания');
  for(const {prompt,difficulty} of cases){
    const game=buildMissions(prompt,null,difficulty);
    if(!game||!parseGame(game))throw Error(prompt);
    const result=verifyProgram(game.program,suitableText);
    report.seeds.add(game.world.seed);
    report.programs.add(game.program.code);
    report.steps+=result.steps;
    report.games++;
  }
  console.log('Локальные прохождения',report.games,'разных программ',report.programs.size,'шагов',report.steps);
  console.log('Разных seed мира',report.seeds.size);
  let pairs=0,triples=0;
  function check(indices){
    const text=indices.map(i=>ideas[i]).join('. ');
    const expected=indices.map(i=>ids[i]).join();
    if(missionIds(text).join()!==expected)throw Error('Порядок заданий: '+text);
    try {
      const game=buildMissions(text,null,'hard');
      if(!parseGame(game))throw Error('Игра не прошла проверку сервера');
    }catch(cause){throw Error(text,{cause});}
  }
  for(const a of ideas.keys())for(const b of ideas.keys()){
    if(a===b)continue;
    check([a,b]);pairs++;
    if(process.argv.includes('--triples'))for(const c of ideas.keys()){
      if(a===c||b===c)continue;
      check([a,b,c]);triples++;
    }
  }
  console.log('Проверено пар',pairs,'троек',triples);
  process.exit(0);
}
const index=process.argv[2]===undefined?randomInt(cases.length):Number(process.argv[2]);
if(!Number.isInteger(index)||!cases[index])throw Error('Укажи индекс 0..119');
console.log('Проверено текстов:',cases.length,'Пример:',index,cases[index]);
if(process.argv[3]==='--live'){
  try {process.loadEnvFile(new URL('../.env',import.meta.url));} catch(e){if(e.code!=='ENOENT')throw e;}
  const config=providers(process.env);
  if(!config.router)throw Error('Нет ключа выбранного провайдера');
  const dir=process.env.IGROLAB_DATA_DIR||fileURLToPath(new URL('../',import.meta.url));
  const book=ledger(dir,resolve(dir,'accounts.json'));
  const game=await paidScope(book,async()=>{
    bindPayment(book.start('cli',randomUUID(),'prompts',cases[index]));
    try{
      const data=await writeGame({...config,...cases[index],longPlay:true});
      completePayment(data?200:422,{data});
      return data;
    }catch(e){completePayment(502,{});throw e;}
  });
  if(!game)throw Error('Игра отклонена генератором');
  console.log(game.title,game.story,verifyProgram(game.program));
}