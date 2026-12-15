import { requestedHero } from './hero-choice.mjs';
import { demoWorld } from './procedural.mjs';
import { verifyProgram } from './game-program.mjs';
import { sample } from './expedition.mjs';
import { adventures } from './adventures.mjs';
import {buildRule,effects,readRules} from './block-rules.mjs';

// Each mission adds objects, rules and a test path to the same bounded game program.
// Object positions are local to the district. No user text is emitted as code.
const festivalTasks = {
  detective:'найди картину для музея', clinic:'помоги котёнку',
  pizza:'испеки пиццу для гостей', delivery:'разнеси приглашения', football:'начни с победного гола',
  lighthouse:'освети путь кораблям', town:'построй гостевые дома', chase:'уведи курицу от сцены',
  melody:'сыграй гимн друзей', volcano:'спаси яйца у вулкана', garden:'вырасти тыкву для ярмарки',
  parking:'расставь такси у сцены', rescue:'помоги друзьям улететь', cafe:'устрой обед в кафе',
  fish:'наполни аквариум', bridge:'построй мост к башне', trade:'добудь ключ от ворот',
  maze:'открой путь через лабиринт', lantern:'зажги огни на аллее', pets:'подготовь щенка к параду',
  solar:'верни электричество', traffic:'проведи такси к сцене',
};

const missions = {
  detective: [/детектив|улики|пропал.{0,12}картин|расследован/iu,'Тайна пустой рамы','explorer',m=>{
    m.add('frame','furniture_pictureframe_large_a',-6,1,3);
    m.add('witness','buddy',8,6,2);
    m.add('clue','key',-10,10,1.3,true);
    m.add('cache','dungeon_chest_gold',5,17,2.4);
    m.add('picture','furniture_pictureframe_medium',5,17,2,true);
    m.visit('frame','Осмотри раму. На ней след золотой краски.');
    m.visit('witness','Расспроси смотрителя о золотом следе.','show("clue");turn("witness",3.14);');
    m.visit('clue','Смотритель заметил ключ. Подбери его.','hide("clue");');
    m.visit('cache','Открой золотой сундук.','hide("cache");show("picture");');
    m.during('move("picture",x,z);lift("picture",2.3);');
    m.visit('frame','Верни найденную картину в музей.','move("picture",ox("frame"),oz("frame"));');
  }],
  clinic: [/ветеринар|вылеч|лечи.{0,15}кот|врач/iu,'Пушистый пациент','doctor',m=>{
    m.add('patient','buddy',2,1,1.6);
    m.add('bag','dungeon_bottle_a_green',-10,8,1.4);
    m.add('bed','pad',9,14,3);
    m.visit('patient','Осмотри котёнка. Он хромает.');
    m.visit('bag','Принеси зелёный флакон из аптеки.','hide("bag");');
    m.visit('patient','Обработай лапку. Пора прогуляться!');
    m.during('escort("patient",0.85);');
    m.visit('bed','Проводи котёнка на коврик. Подожди его.','',false,3,'near("bed",3)&&touch("patient","bed",4)',1.2);
  }],


  pizza: [/пиццери|испеки пицц/iu,'Пиццерия','chef',m=>{
    m.add('tomato','restaurant_crate_tomatoes',-8,3,2);
    m.add('oven','restaurant_oven',0,10,3);m.start('turn("oven",3.14);');
    m.add('pizza','pizza',0,10,1.3,true);m.add('desk','restaurant_table_round_a',11,14,3);
    m.visit('tomato','Забери помидоры.','hide("tomato");');
    m.visit('oven','Испеки пиццу.','show("pizza");ready=t+1.5;',true,2.4,'',1.65);
    m.during('if(t>=ready){move("pizza",x,z);lift("pizza",2);}');
    m.visit('desk','Отнеси готовую пиццу гостям.','hide("pizza");',true,2.4,'t>=ready&&near("desk",2.4)&&action');
  }],
  delivery: [/курьер|развез|достав.{0,14}посыл/iu,'Почтовый маршрут','courier',m=>{
    m.add('parcel','crate_A_big',0,0,1.3);
    m.add('postman','buddy',-1.65,0,1.9);m.start('turn("postman",2.65);');
    m.during('if(near("postman",4)){turn("postman",sin(t*3)*0.45+2.6);}');
    m.visit('parcel',m.previous==='football'?'Гол! Забери у почтальона приглашения для болельщиков.':m.festival?'Забери приглашения на праздник.':'Забери посылки со склада.');
    m.during('move("parcel",x,z);lift("parcel",2.3);');
    for(let i=1;i<=3;i++){
      const home='home'+i;
      m.add(home,'building_home_A_red',i===1?-12:i===2?11:0,i*5,4);
      m.visit(home,(m.festival?'Отнеси приглашение №':'Доставь посылку №')+i+' в отмеченный дом.',i===3?'hide("parcel");':'',true,3);
    }
  }],
  football: [/футбол(?!к)|мяч.{0,20}ворот/iu,'Решающий гол','footballer',m=>{
    m.add('ball','ball',0,0,1);
    m.add('net','goal',0,15,6);
    m.add('keeper','buddy',0,10,2);m.start('turn("keeper",3.14);');
    m.during('move("keeper",ox("net")+4*sin(t*1.7),oz("net")-5);');
    m.visit('ball','Подойди к мячу и ударь, когда вратарь отойдёт.','',true,1.8,'',1.55);
    m.visit('net','Мяч в игре! Если вратарь поймает, повтори удар.','',false,2,
      'touch("ball","net",1.3)',1.55,
      'seek("ball",ox("net"),oz("net"),11);if(touch("ball","keeper",1.1)){move("ball",ox("net"),oz("net")-15);stage-=1;score(stage*10);focus("ball");hint("Вратарь поймал мяч. Ударь ещё раз!");}');
  }],
  lighthouse: [/маяк.{0,10}гас|чин.{0,12}маяк|подзаря/iu,'Маяк в тумане','captain',m=>{
    m.add('charge','battery',-7,1,1.6);m.add('tower','building_tower_A_blue',8,12,6);
    m.add('beacon','lamp',8,12,2,true);
    m.visit('charge','Заряди батарею на станции.','hide("charge");');
    m.visit('tower','Почини маяк у берега.','show("beacon");lift("beacon",5);',true,3);
  }],
  town: [/постро.{0,12}город|аренд|засели/iu,'Город мастеров','builder',m=>{
    for(let i=1;i<=3;i++){
      const x=(i-2)*11,z=i===2?14:4;
      m.add('plot'+i,'pad',x,z,4);
      m.add('house'+i,'building_home_B_blue',x,z,5,true);
      m.visit('plot'+i,i===1?'Построй первый дом.':'Вложи арендную плату в новый дом.','hide("plot'+i+'");show("house'+i+'");');
      m.visit('house'+i,'Засели семью и получи арендную плату.','',true,3);
    }
  }],
  chase: [/куриц|погон[яю]|гонится за мной/iu,'Побег на ферме','farmer',m=>{
    m.add('start','pad',0,0,3);m.add('chick','chick',-12,-6,4);m.add('hideout','building_home_B_red',10,15,5);
    m.visit('start','Встань на площадку и приготовься бежать.','',false);
    m.during('seek("chick",x+dx*1.6,z+dz*1.6,'+m.speed+');if(near("chick",2))lose("Курочка догнала тебя. Попробуй ещё раз!");');
    m.visit('hideout','Беги в домик, пока курица не догнала!','',false,2.7);
  }],
  melody: [/мелоди|музыкальн.{0,10}плит/iu,'Плитки мелодии','artist',m=>{
    for(let i=0;i<5;i++){
      const id='note'+i;
      m.add(id,'pad',[-9,7,-4,11,0][i],i*4,3);
      m.visit(id,'Наступи на подсвеченную плитку '+(i+1)+' из 5.','resize("'+id+'",0.5);',false,1.4);
    }
  }],
  volcano: [/(?:дракон|яйц).{0,55}лав|лав.{0,28}яйц/iu,'Гнездо у вулкана','dragon',m=>{
    m.add('heat','lava',-11,4,5);
    m.during('move("heat",ox("nest")-10+4*sin(t),oz("nest")-9);if(near("heat",2.4))lose("Слишком горячо! Обойди лаву.");');
    for(let i=0;i<2;i++){
      m.add('egg'+i,'egg',i?9:-9,i?9:0,1.5);
      m.visit('egg'+i,'Забери яйцо и обойди лаву.','hide("egg'+i+'");');
    }
    m.add('nest','ring',0,16,2);
    m.visit('nest','Верни яйца в гнездо на вершине.');
  }],
  garden: [/вырасти|выращ|полива|тыкв/iu,'Урожай к ярмарке','farmer',m=>{
    m.add('water','bucket_water',-10,3,2);m.add('crop','halloween_pumpkin_orange',0,8,2);
    m.add('market','building_market_blue',11,14,5);
    m.start('resize("crop",0.32);');
    m.visit('water','Набери воду в ведро.');
    m.visit('crop','Полей тыкву. Подожди, пока она вырастет.','ready=t+1.6;',true,2,'',1.8);
    m.visit('crop','Собери спелую тыкву.','hide("crop");',true,2,'t>=ready&&near("crop",2)&&action',0,
      'resize("crop",min(1.3,1.3-(ready-t)*0.6));');
    m.visit('market','Продай тыкву на рынке.','',true,3);
  }],
  parking: [/паркуй|парковк|припарку/iu,'Точная парковка','racer',m=>{
    m.add('taxi','city_car_taxi',0,0,3);
    m.visit('taxi','Садись за руль такси.');
    m.during('move("taxi",x,z);');
    for(let i=0;i<3;i++){
      m.add('spot'+i,'pad',(i===0?-10:i===1?10:0),4+i*6,4);
      m.visit('spot'+i,'Остановись в центре площадки и нажми «Действие».','',true,1.5,'!dx&&!dz&&action&&near("spot'+i+'",1.5)');
    }
  }],
  rescue: [/друзей.{0,25}ракет|отведи.{0,12}ракет/iu,'Последний рейс','astronaut',m=>{
    m.add('pal','buddy',-10,2,1.6);m.add('mate','buddy',11,7,1.6);m.add('ship','space_lander_a',0,17,5);
    m.visit('pal','Позови первого друга.');
    m.during('escort("pal",-1);');
    m.visit('mate','Найди второго друга.');
    m.during('escort("mate",1);');
    m.visit('ship','Подожди обоих друзей у корабля и взлетай.','lift("ship",3);',true,3,
      'near("ship",3)&&touch("pal","ship",4)&&touch("mate","ship",4)&&action');
  }],
  cafe: [/кафе|робот.{0,30}батаре/iu,'Кафе роботов','chef',m=>{
    m.add('cell','battery',-8,3,1.3);m.add('bot','buddy',0,9,2);m.add('desk','restaurant_table_round_a_decorated',11,13,3);
    m.start('turn("bot",3.14);');
    if(!m.invited){
      m.add('guest','buddy',14,17,1.7);
      m.start('turn("guest",3.14);');
      m.during('if(near("bot",5)||stage>FIRST){seek("guest",ox("desk"),oz("desk")+2,2.4);}');
    }
    if(m.invited){
      for(const [i,x,z] of [[1,9,13],[2,11,15],[3,13,13]]){
        const id='guest'+i;
        m.add(id,'buddy',x,z,1.4,true);
        m.start('turn("'+id+'",'+Math.atan2(11-x,13-z).toFixed(2)+');');
        m.during('show("'+id+'");',true);
      }
    }
    m.visit('cell',m.invited?'Три гостя пришли по приглашениям! Найди батарейку для робота.':m.festival?'Гости ждут обед! Найди батарейку для официанта.':'Возьми запасную батарейку.','hide("cell");');
    m.visit('bot','Вставь батарею в робота-официанта.');
    m.during('if(near("desk",4)){seek("bot",ox("desk")+1.7,oz("desk"),6);}else{escort("bot",-1);}');
    m.visit('desk','Вместе с роботом подай обед гостям.','',true,2.5,
      m.invited?'':'touch("bot","desk",4)&&touch("guest","desk",3)&&near("desk",2.5)&&action');
  }],
  fish: [/аквариум|уровнем воды/iu,'Дом для рыбок','diver',m=>{
    m.add('tank','aquarium',6,11,4);m.add('tap','bucket_water',-7,1,1.8);
    m.add('waterline','water',6,11,2.9);
    for(let i=1;i<=3;i++){
      m.visit('tap','Набери ведро воды.');
      m.visit('tank','Наполни аквариум. Уровень '+(i-1)+' из 3.','lift("waterline",'+i*.62+');',true,3);
    }
  }],
  bridge: [/стро.{0,14}мост/iu,'Мост к башне','builder',m=>{
    if(m.approach){
      m.add('bank','ring',m.approach*1.35,-2,2);
      m.visit('bank','Обойди реку по берегу к кольцу.','',false);
    }
    m.add('tower','building_tower_B_red',0,18,6);
    for(let i=0;i<3;i++){
      m.add('beam'+i,'beam',0,4+i*4,4,true);
      m.add('tool'+i,'crate_A_small',0,i*4,1.5,i>0);
      if(i)m.start('lift("tool'+i+'",0.4);');
      m.visit('tool'+i,'Уложи секцию моста '+(i+1)+' из 3.','show("beam'+i+'");hide("tool'+i+'");'+(i<2?'show("tool'+(i+1)+'");':''));
    }
    m.start('span("beam0","beam1","beam2");');
    m.visit('tower','Перейди мост к башне.','',false,2.7);
  }],
  trade: [/обменя|обмен.{0,8}ракуш/iu,'Морской обмен','pirate',m=>{
    for(let i=0;i<2;i++){
      m.add('shell'+i,'shell',i?9:-9,i*5,1.3);
      m.visit('shell'+i,'Подбери ракушку '+(i+1)+' из 2.','hide("shell'+i+'");',false);
    }
    m.add('key','key',-4,9,1.5);m.add('gate','halloween_arch_gate',0,17,6);
    m.visit('key','Обменяй две ракушки на ключ.','hide("key");');
    m.visit('gate','Открой ворота ключом.');
  }],
  maze: [/лабиринт/iu,'Часовые двери','explorer',m=>{
    m.add('entry','ring',m.approach,-3,2);
    m.visit('entry','Зайди в лабиринт через кольцо.','',false);
    for(let i=0;i<3;i++){
      const z=4+i*5,x=i===1?3:-3;
      for(let j=-2;j<=2;j++) if(j!==Math.sign(x)) {
        const id='wall'+i+'x'+(j+2);
        m.add(id,'box',j*3,z,2.8);m.start('solid("'+id+'",1.48);');
      }
      m.add('door'+i,'beam',x,z,2.8);
      m.start('solid("door'+i+'",1.24);');
      m.add('step'+i,'pad',x,z-1.6,2);
      m.visit('step'+i,'Стой на плитке, пока дверь не откроется.','hide("door'+i+'");',false,1.4,
        'near("step'+i+'",1.5)&&floor(t/5)%2==0',5.15,
        'lift("door'+i+'",3*(1-floor(t/5)%2));');
    }
    m.add('exit','ring',3,18,2);
    m.visit('exit','Выйди из лабиринта.','',false);
  }],
  lantern: [/зажги фонар|зажечь фонар/iu,'Дорожка огней','wizard',m=>{
    for(let i=0;i<4;i++){
      m.add('fire'+i,'lamp',[-9,6,-5,9][i],i*5,2);
      m.start('resize("fire'+i+'",0.45);');
      m.visit('fire'+i,'Зажги новый фонарь. Не возвращайся к старым!','resize("fire'+i+'",1.25);',false);
      m.during('if(stage>FIRST+1&&near("fire'+i+'",0.65))lose("Фонарь погас. Попробуй другой путь.");');
    }
  }],
  pets: [/питомник|зверят|выгул/iu,'Прогулка с щенком','explorer',m=>{
    m.add('pet','pup',-8,2,1.4);m.add('park','tree',10,6,4);m.add('food','restaurant_crate_carrots',-1,16,2);
    m.visit('pet','Позови щенка на прогулку.');
    m.during('escort("pet",0.85);');
    m.visit('park','Подожди щенка у дерева.','',false,2.2,'near("park",2.2)&&touch("park","pet",3.9)',.35);
    m.visit('food','Покорми щенка у ящика с морковью.','move("pet",ox("food")-1,oz("food"));',true,2,'near("food",2)&&action&&touch("pet","food",4)');
  }],
  solar: [/солнечн.{0,8}панел/iu,'Солнечная станция','astronaut',m=>{
    m.add('base','pad',-10,-5,2);
    m.visit('base','Иди к началу солнечной станции.','',false);
    for(let i=0;i<3;i++){
      m.add('panel'+i,'space_solarpanel',i===1?11:-10,i*8,3.8);
      m.add('rock'+i,'rock',i===1?-7:7,i*8-4,2);
      m.during('move("rock'+i+'",ox("rock'+i+'"),oz("panel'+i+'")-4+0.55*sin(t));if(near("rock'+i+'",1.25))lose("Камень на пути. Иди по краю площадки.");');
      if(i){
        m.add('path'+i,'pad',i===1?11:-10,i*8-8,2);
        m.visit('path'+i,'Пройди по безопасной площадке.','',false,1.3);
      }
      m.visit('panel'+i,'Почини панель '+(i+1)+' из 3. Берегись камней.');
    }
  }],
  traffic: [/светофор/iu,'Зелёный коридор','courier',m=>{
    m.add('car','city_car_taxi',0,-2,3);
    for(let i=0;i<3;i++){
      m.add('signal'+i,'traffic',2,i*7,2.7);
      m.visit('signal'+i,'Включи зелёный, чтобы такси проехало.','turn("signal'+i+'",3.14);');
      m.during('seek("car",ox("signal'+i+'")-2,oz("signal'+i+'")+5,6);',true);
    }
    m.visit('car','Дождись такси у последнего светофора.','',false,2,
      'oz("car")>=oz("signal2")+4',1.8);
  }],
};

for(const [id,{label,pattern,hero,goal,build}] of Object.entries(adventures)){
  missions[id]=[pattern,label,hero,build];
  festivalTasks[id]=goal;
}
export const stageTasks=Object.freeze({...festivalTasks,football:'полный матч 3 на 3 с напарником и соперниками, два тайма по 60 секунд'});

// Process positive and negative clauses in order, preserving unrelated tasks on edits.
export function missionIds(text,previous=[]){
  if(/город друзей|праздник в городе/iu.test(text)&&!previous.length)return ['bridge','delivery','cafe'];
  let keys=[...previous];
  for(const clause of text.split(/[,;.!?·]|\s+(?:а |но )?(?=убери|удали|добавь|оставь|вместо|замени|без |не хочу|(?<!не )хочу )/iu)){
    const parts=clause.split(/\s+на\s+/iu);
    const replace=/замени|поменяй/iu.test(clause)&&parts.length>1;
    for(const [index,part] of (replace?parts:[clause]).entries()){
      const found=Object.keys(missions).map(id=>[id,part.search(missions[id][0])]).filter(([,at])=>at>=0);
      if((previous.includes('bridge')||/оставь только|замени|убери|вместо|без |не хочу/iu.test(clause))&&/мост/iu.test(part)&&!found.some(([k])=>k==='bridge'))found.push(['bridge',part.indexOf('мост')]);
      if(found.length&&/оставь только/iu.test(part))keys=[];
      for(const [id,at] of found.sort((a,b)=>a[1]-b[1])){
        if((replace&&index===0)||/(?:^|\s)(?:убери|удали|исключи|вместо|без|не хочу|не надо|не добавляй|не играю|не играть)(?:\s+[\p{L}]+){0,3}\s*$/iu.test(part.slice(0,at))){
          keys=keys.filter(key=>key!==id);
        }else if(!keys.includes(id))keys.push(id);
      }
    }
  }
  return keys;
}

const openings={
  detective:'Из музея исчезла картина. На пустой раме остались следы. Выясни, куда они ведут!',
  clinic:'В клинику принесли хромающего котёнка. Помоги ему снова бегать.',
  delivery:'Жители ждут посылки. Успей разнести их до закрытия почты.',
  pizza:'Первые гости уже за столом. Найди продукты и подай горячую пиццу.',
  bridge:'Башня отрезана от берега. Собери переход и доберись до ворот.',
  football:'На поле остался один мяч. Обойди вратаря и выведи команду в финал.',
  lighthouse:'Корабли потеряли берег в тумане. Верни маяку свет.',
  chase:'С фермы сбежала огромная курица. Доберись до укрытия.',
  maze:'Двери меняют положение. Выбери момент и найди выход.',
  pets:'Щенок впервые в парке. Покажи ему дорогу и покорми после прогулки.',
  volcano:'Лава уже близко. Перенеси яйца дракона в безопасное место.',
  melody:'Музыканты забыли ноты. Восстанови мелодию на звучащих плитах.',
  traffic:'Такси опаздывает на концерт. Переключай светофоры по пути.',
  garden:'Для ярмарки нужна большая тыква. Полей грядку и собери урожай.',
  town:'Семьи ищут новый дом. Построй квартал и засели его.',
  parking:'У площади тесно. Расставь машины по свободным местам.',
  rescue:'До старта ракеты осталось найти друзей. Приведи их на площадку.',
  cafe:'У роботов обеденный перерыв. Заряди помощника и обслужи гостей.',
  fish:'Рыбкам нужен новый дом. Наполни аквариум и следи за водой.',
  trade:'Хранитель спрятал ключ от ворот. Предложи ему две ракушки.',
  lantern:'На аллее погасли фонари. Освети дорогу для друзей.',
  solar:'Станция осталась без энергии. Почини панели и обходи камни.'
};

export function savedMissions(game) {
  const match=game?.program?.code.match(/^let route_([a-z_]+)=0,/);
  const keys=match?.[1].split('_');
  return keys?.length<=3 && keys.every(k=>Object.hasOwn(missions,k)) ? keys : [];
}

export function missionStory(keys){
  if(keys.length===1)return openings[keys[0]]??adventures[keys[0]].story;
  const tasks=keys.map(key=>festivalTasks[key]);
  if(keys[0]!=='football' && keys.includes('football'))tasks[keys.indexOf('football')]='забей гол за команду';
  return 'Сегодня праздник друзей! '+tasks[0][0].toUpperCase()+tasks[0].slice(1)+
    (tasks.length===3?', '+tasks[1]:'')+' и '+tasks.at(-1)+'.';
}

export function buildMissions(prompt,current,difficulty='normal') {
  const keys=missionIds(prompt,savedMissions(current));
  if(keys.length>3)throw Error("До трёх заданий");
  if(!keys.length)return null;
  const game=compose(keys,prompt,current,difficulty,keys.join()==='bridge,delivery,cafe'?'city':'');
  // A timed goalkeeper can block a direct shot. Exercise an actual second shot.
  const kick=game.program.test.findIndex(step=>step.to.endsWith('_ball'));
  if(kick>=0){
    const test=game.program.test;
    const shot=test[kick];
    test.splice(kick+1,0,{...shot,wait:1.55},{...shot,wait:1.55});
  }
  return tested(game,keys,prompt,current,difficulty,keys.join()==='bridge,delivery,cafe'?'city':'');
}

export function buildBlocks(prompt,rows,difficulty='normal',current=null){
  const blocks=readRules(rows);
  const game=compose(blocks.map((_,i)=>'rule'+i),prompt,current,difficulty,'',blocks);
  verifyProgram(game.program);
  return {...game,blocks};
}

function compose(keys,prompt,current,difficulty,finale='',blocks=null){
  const world=demoWorld(prompt,current?.world);
  const theme=/сладк|конфет/iu.test(prompt)?'candy':/лун[еау]|планет|космо/iu.test(prompt)?'space':/океан|подвод/iu.test(prompt)?'ocean':current?.theme||'forest';
  const hero=(keys[0]==='clinic' && !current && !/играю за/iu.test(prompt)?'doctor':requestedHero(prompt,current))||current?.hero||(blocks?'explorer':missions[keys[0]][2]);
  const festival=keys.length>1;
  const story=blocks?'Следуй своим правилам. Твоя цель — '+blocks.map(row=>effects[row[2]]).join(', затем ')+'.':
    finale==='city'?'Почини мост, разнеси приглашения и открой кафе. Затем вернись к Мире на площадь.':missionStory(keys);
  const title=blocks?'Мои правила · '+effects[blocks[0][2]]:keys.map(k=>missions[k][1]).join(' · ').slice(0,55);
  const setup=[],steps=[],rules=[];
  const speed={easy:2,normal:3,hard:4.2}[difficulty];
  const radius=keys.length>1?50:30;
  const mirror=world.seed%2===0?1:-1;
  for(const [index,key] of keys.entries()){
    const originX=(keys.length===1?0:[0,28,-28][index]*mirror)+Math.round(sample(world.seed,index,8)*24)/4-3;
    const originZ=(keys.length===1?6:[4,26,23][index])+Math.round(sample(world.seed,index,3)*12)/4;
    const prefix='m'+index+'_';
    const local=code=>code.replace(/"([a-z][a-z0-9]*)"/g,(_,id)=>'"'+prefix+id+'"');
    const ongoing=[];
    const lateral=sample(world.seed,index,43)>.5?1:-1;
    const spread=.78+sample(world.seed,index,47)*.44;
    const depth=.83+sample(world.seed,index,45)*.26;
    const build=blocks?m=>buildRule(m,blocks[index]):missions[key][3];
    build({
      festival,previous:keys[index-1],invited:keys.slice(0,index).includes('delivery'),
      speed,approach:index===2?11*mirror:0,bossSpec:current?.director?.boss,
      add(id,model,x,z,size,hidden=false){
        // Keep mechanics with fixed distances (goal, maze, bridge, hazards) in local units.
        if(['delivery','parking','garden','pets','town','rescue','fish','pizza','trade','melody','lighthouse'].includes(key)){
          x=Math.round(x*lateral*spread*4)/4;
          z=Math.round(z*depth*4)/4;
          if(key==='delivery'&&id==='postman')x=-1.65;
          if(key==='parking'&&id==='spot1'&&world.layout==='perimeter')z=3;
        }
        setup.push('spawn("'+prefix+id+'","'+model+'",'+(originX+x)+','+(originZ+z)+','+size+');');
        if(model.startsWith('building_')||model==='restaurant_oven'||model==='aquarium'||model==='space_lander_a'){
          setup.push('solid("'+prefix+id+'",'+Math.min(1.8,size*.36).toFixed(2)+');');
        }
        if(hidden)setup.push('hide("'+prefix+id+'");');
      },
      start(code){setup.push(local(code));},
      during(code,once=false){ongoing.push({from:steps.length,once,code:local(code.replace('FIRST',String(steps.length)))});},
      visit(id,label,effect='',press=true,range=2,condition='',wait=0,frame='',visits=1){
        const reach=Number((range*{easy:1.25,normal:1,hard:.8}[difficulty]).toFixed(2));
        const when=condition||'near("'+id+'",'+reach+')'+(press?'&&action':'');
        steps.push({to:prefix+id,label,effect:local(effect),when:local(when),frame:local(frame),press,wait,visits});
      },
    });
    for(const {from,once,code} of ongoing){
      rules.push('if(stage>='+from+'&&stage<'+(once?from+1:steps.length)+'){'+code+'}');
    }
  }
  if(finale==='crew'||finale==='captain'){
    const team=finale==='crew';
    const start=steps.length;
    setup.push('spawn("harbor","building_tower_A_blue",0,-14,5);spawn("lens","crystal",'+(team?5:17)+',-12,1.8);spawn("signal","star",0,-14,3);hide("signal");');
    rules.push('if(stage=='+(start+1)+'){move("lens",x,z);lift("lens",2);}');
    steps.push({to:'lens',label:team?'Возьми у друзей линзу.':'Подбери линзу на берегу.',effect:'',when:'near("lens",2)&&action',frame:'',press:true,wait:0},
      {to:'harbor',label:'Подай кораблю сигнал с башни!',effect:'hide("lens");show("signal");lift("signal",5);',when:'near("harbor",3)&&action',frame:'',press:true,wait:0});
  }else if(finale){
    const help=finale==='team';
    setup.push('spawn("m0_mira","buddy",0,-13,2);spawn("m0_light","battery",'+(help?5:17)+',-12,1.8);');
    const start=steps.length;
    rules.push('if(stage=='+(start+1)+'){move("m0_light",x,z);lift("m0_light",2);}');
    steps.push({to:'m0_light',label:help?'Друзья принесли батарею к площади. Подбери её!':'Финал! Найди батарею для праздничных огней.',effect:'',when:'near("m0_light",2)&&action',frame:'',press:true,wait:0},
      {to:'m0_mira',label:'Отнеси батарею Мире на площадь и включи огни!',effect:'hide("m0_light");',when:'near("m0_mira",2)&&action',frame:'',press:true,wait:0});
  }
  function show(i){
    if(i===steps.length&&blocks)return 'win("Все твои правила сработали. Победа!");';
    if(i===steps.length&&finale==='crew')return 'win("Команда маяка! Вы встретили корабль, и капитан пригласил всех на борт.");';
    if(i===steps.length&&finale==='captain')return 'win("Хранитель берега! Корабль в гавани. Капитан доверил тебе маяк.");';
    if(i===steps.length&&finale)return finale==='team'?'win("Огни дружбы! Вместе вы осветили весь город.");':'win("Праздник открыт! Ты вернул свет на площадь.");';
    if(i===steps.length&&festival){
      const endings={bridge:'По мосту пришли гости. Вы соединили два берега!',delivery:'Все приглашения вручены. Город собрался на праздник!',
        cafe:'Праздник начался! Роботы подали последний заказ.',rescue:'Все на борту. Ракета летит домой!',
        clinic:'Пушок здоров и снова может бегать!',detective:'Картина в музее. Дело закрыто!'};
      if(endings[keys.at(-1)])return 'win("'+endings[keys.at(-1)]+'");';
    }
    if(i===steps.length)return festival?'win("Праздник удался! Все друзья в сборе!");':'win("Все задания выполнены!");';
    const step=steps[i];
    return 'focus("'+step.to+'");hint("'+(i+1)+'/'+steps.length+' · '+step.label+'");';
  }
  const looped=blocks?.some(row=>row.length===7);
  const stages=steps.map(({frame,when,effect},i)=>
    'if(stage=='+i+'){'+frame+'if('+(looped&&!frame?'':'stage=='+i+'&&')+when+'){'+effect+'stage+=1;'+
      (looped&&i<steps.length-1?'':'score(stage*10);')+show(i+1)+'}}');
  // Split long chains to stay within the interpreter's nesting limit.
  const dispatch=blocks&&stages.length>18?
    'if(stage<9){'+stages.slice(0,9).join('else ')+'}else if(stage<18){'+stages.slice(9,18).join('else ')+'}else{'+stages.slice(18).join('else ')+'}':
    stages.length<=10?stages.join('else '):
    'if(stage<10){'+stages.slice(0,10).join('else ')+'}else{'+stages.slice(10).join('else ')+'}';
  const variables=looped?',loops=0':'';
  const code='let route_'+keys.join('_')+'=0,stage=0,ready=0,festivalV2=1,beaconStory=1'+variables+';function setup(){arena('+radius+');'+setup.join('')+show(0)+'}function tick(){'+rules.join('')+dispatch+(looped?'score(stage*10);':'')+'}';
  const test=steps.flatMap(({to,press,wait,visits=1})=>Array.from({length:visits},()=>({to,press,wait})));
  return {title,story,hero,theme,world,
    difficulty,template:'program',mode:'quest',item:'star',mission:'collect',count:2,speed:3,obstacles:0,
    program:{v:1,code,test}};
}

// Retry placement locally, retaining the requested objectives and difficulty.
function tested(game,keys,prompt,current,difficulty,finale){
  let problem;
  for(let i=0;i<4;i++){
    try{verifyProgram(game.program);return game;}catch(err){problem=err;}
    if(i<3){
      const world={...game.world,seed:(game.world.seed+2654435761)>>>0};
      game=compose(keys,prompt,{...current,world,hero:game.hero,theme:game.theme},difficulty,finale);
      const shot=game.program.test.find(s=>s.to.endsWith('_ball'));
      if(shot)game.program.test.splice(game.program.test.indexOf(shot)+1,0,{...shot,wait:1.55},{...shot,wait:1.55});
    }
  }
  throw problem;
}

export function chapterMission(spec,keys,index,helped=false,coast=false){
  if(keys==='blocks')return {...buildBlocks('',spec.blockChapter,spec.difficulty,spec),hero:spec.hero};
  const finale=index===4&&spec.season==='festival'&&spec.program.code.includes('festivalV2=1')?
    coast?(helped?'crew':'captain'):(helped?'team':'solo'):'';
  const world={...spec.world,seed:(spec.world.seed+Math.imul(index,2654435761))>>>0,
    time:['day','day','dusk','night','day'][index]??spec.world.time};
  const input={...spec,world};
  const next=tested(compose(keys,'',input,spec.difficulty,finale),keys,'',input,spec.difficulty,finale);
  return {...next,hero:spec.hero,story:'Этап '+(index+1)+' · '+next.story.slice(0,145)};
}
