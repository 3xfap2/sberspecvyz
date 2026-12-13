import { heroNames } from './heroes.mjs';

// Match complete names before individual nouns ("рыба-корова" is not a cow).
const stems = {
  fox:'лис(?:а|у|е|ы|ой|енок|енк\\p{L}*|ичк\\p{L}*)?', cat:'кот(?:[ауые]|ом|ик\\p{L}*|ен\\p{L}*)?|кошк\\p{L}*',
  crab:'краб\\p{L}*', robot:'робот(?:а|у|ом|ик\\p{L}*)?', shibainu:'собак\\p{L}*|пес|песик\\p{L}*|щен\\p{L}*',
  deer:'оленен\\p{L}*', stag:'олен(?:ь|я|ем|ю)', wolf:'вол(?:к|чон)\\p{L}*',
  horse:'лошад\\p{L}*|конь|конем|коня|пони', donkey:'осл\\p{L}*|осел',
  trex:'тираннозавр\\p{L}*|тиранозавр\\p{L}*|т[ -]?рекс\\p{L}*|t[ -]?rex|динозавр\\p{L}*',
  velociraptor:'раптор\\p{L}*', frog:'лягуш\\p{L}*', snake:'зме(?:я|ей|ю|йка)', spider:'пауч\\p{L}*',
  clownfish:'рыб(?:а|ка|кой|у|ку)', tuna:'тунц\\p{L}*', mantaray:'мант[ау]', goldfish:'золот\\p{L}* рыб\\p{L}*',
  builder:'часовщи[цк]\\p{L}*', chef:'повар\\p{L}*|пекар\\p{L}*|шеф|кондитер\\p{L}*', astronaut:'астронавт\\p{L}*',
  diver:'дайвер\\p{L}*', pilot:'летчи\\p{L}*', doctor:'доктор\\p{L}*', explorer:'исследовател\\p{L}*|турист\\p{L}*',
  wizard:'маг(?:а|ом)?|чародей', witch:'ведьм\\p{L}*|фе(?:я|ей|ю)', king:'корол(?:ь|ем|я)', artist:'художни\\p{L}*',
  bear:'медве\\p{L}*|мишк\\p{L}*', bunny:'зай(?:ч|к|ц)\\p{L}*|крол\\p{L}*', lion:'льв\\p{L}*', mouse:'мыш\\p{L}*',
  pig:'свин\\p{L}*|порос\\p{L}*', duck:'утк\\p{L}*|утен\\p{L}*', dragon:'дракон\\p{L}*', mushroom:'гриб(?:ом|а|оч\\p{L}*)?',
  bee:'пчел\\p{L}*', alien:'пришелец|пришельц\\p{L}*',
};
const rules = new Map(Object.entries(heroNames).map(([id,label]) => {
  const name=label.toLowerCase().replaceAll('ё','е');
  const base=name.replace(/[аяь]$/u,'');
  const noun=name===base ? name+'(?:а|ом|у)?' : base+'(?:а|я|у|ю|ой|ей|ом|ем|ь|ы|е)';
  return [id,new RegExp('(?<!\\p{L})(?:'+[name,noun,id,stems[id]].filter(Boolean).join('|')+')(?!\\p{L})','gu')];
}));

export function requestedHero(prompt, current) {
  const text=prompt.toLowerCase().replaceAll('ё','е');
  const candidates=[];
  for(const [id,re] of rules) for(const match of text.matchAll(re)){
    const before=text.slice(0,match.index);
    if(/(?:^|\s)(?:мальчик|девочка|ребенок|школьник|школьница|человек)\s/u.test(before)&&!/(?:за|быть|на|буду|я|герой)\s*$/u.test(before))continue;
    if(/(?:^|[\s,])(?:не|вместо|без|мимо|от|с|со|вместе с|в команде с|в команде|в окружении|покорм\p{L}*|леч\p{L}*|выгули\p{L}*|для спасения|гонится за|бежит за|следуй за|спас\p{L}*|обой\p{L}*|встре\p{L}*|помо\p{L}*|добав\p{L}*|най\p{L}*|ищ\p{L}*|убери|против|друга|питомца)\s+(?:\p{L}+(?:ого|ую|ой|ых)\s+)?$/u.test(before))continue;
    const explicit=/(?:^|[\s,])(?:(?:играю|играть|сыграть|играем) за|быть|стану|играю|играть|геро[йя]|персонаж[а]?|(?:замени|смен[иу]|поменя)[^,.]* на|преврати[^,.]* в|сделай меня|буду|теперь я|я)\s*[-—:]?\s+(?:\p{L}+\s+)?$/u.test(before);
    if(current&&!explicit&&before.trim()&&!/(?:сделай|пусть|будет|хочу|,)\s*$/u.test(before))continue;
    candidates.push({id,explicit,index:match.index,length:match[0].length});
  }
  return candidates.sort((a,b)=>b.explicit-a.explicit||a.index-b.index||b.length-a.length)[0]?.id;
}

// An explicit protagonist takes precedence over a sport, biome or supporting cast.
export function roleHero(prompt) {
  if(/футбол(?!к)|мяч.{0,20}ворот|soccer|football/iu.test(prompt))return 'footballer';
  if(/курьер|развез|почтальон|достав.{0,16}(?:заказ|посыл|пицц)/iu.test(prompt))return 'courier';
  if(/пицц|ресторан|кухн|кафе|готовить|пекарн/iu.test(prompt))return 'chef';
  if(/ферм[аеуы]|урожай|огород|выращ|вырасти тык/iu.test(prompt))return 'farmer';
  if(/стройк|строи(?:ть|т|м)|постро[ийю]/iu.test(prompt))return 'builder';
  if(/гонк|гоняю на|за рул[её]м|парковк/iu.test(prompt))return 'racer';
  if(/самол[её]т|вертол[её]т/iu.test(prompt))return 'pilot';
  if(/косм[оа]|на лун[еу]|ракете|на марсе/iu.test(prompt))return 'astronaut';
  if(/подвод|под водой|аквариум|ныря/iu.test(prompt))return 'diver';
  if(/врач|лечи(?:ть|т|м)|ветеринар|больниц/iu.test(prompt))return 'doctor';
  if(/потуш|туши(?:ть|т|м) пожар/iu.test(prompt))return 'firefighter';
  if(/паркур|лабиринт|(?:мальчик|девочк|реб[её]нок|человек|школьни)\p{L}*/iu.test(prompt))return 'explorer';
}

export function chooseHero(prompt,current,game) {
  const role=requestedHero(prompt,current)||current?.hero||roleHero(prompt);
  if(role)return role;
  if(game.template==='race')return 'racer';
  if(game.template==='flight')return 'pilot';
  const style=game.world?.biome==='native'||!game.world?game.theme:game.world.biome;
  return ({snow:'skier',volcano:'explorer',desert:'explorer',city:'courier',
    ocean:'diver',space:'astronaut',candy:'wizard'})[style]||'explorer';
}
