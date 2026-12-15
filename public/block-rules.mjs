import {boss} from './adventures.mjs';
// Only these data values cross the draft boundary. No Blockly XML or JS is run.
export const triggers={star:'соберу звёзды',key:'найду ключи',pad:'наступлю на плиты',crystal:'зажгу кристаллы',
  coin:'соберу монеты',shell:'найду ракушки',battery:'заряжу батареи'};
export const effects={portal:'открыть портал',friend:'позвать друга',guard:'заманить робота',light:'включить маяк',
  frost:'вызвать ледяного стража',giant:'вызвать великана',storm:'позвать духа грозы',
  ball:'забить мяч в ворота',pup:'научить щенка трюку',boat:'построить переправу'};
export const sensors={close:'я рядом с дроном',moving:'я двигаюсь',even:'чётный повтор',left:'я слева от дрона'};
export const moves={bounce:'подпрыгивать',grow:'вырасти',spin:'вращаться',shrink:'уменьшиться',wave:'летать волной'};
const bosses=['frost','giant','storm'];
export function readRules(value){
  if(!Array.isArray(value)||!value.length||value.length>3)throw Error('Соедини от одной до трёх пар блоков.');
  if(value.filter(row=>bosses.includes(row?.[2])).length>1)throw Error('Оставь одного босса. Для других правил выбери портал, друга, робота или маяк.');
  return value.map(row=>{
    if(!Array.isArray(row)||![3,7].includes(row.length)||typeof row[0]!=='string'||!Object.hasOwn(triggers,row[0])||
       ![1,2,3,4].includes(row[1])||typeof row[2]!=='string'||!Object.hasOwn(effects,row[2]))throw Error('Проверь условия и действия.');
    if(row.length===7&&(![1,2,3].includes(row[3])||typeof row[4]!=='string'||!Object.hasOwn(sensors,row[4])||
      row.slice(5).some(k=>typeof k!=='string'||!Object.hasOwn(moves,k))))throw Error('Проверь повтор и обе команды для дрона.');
    return [...row];
  });
}

function drone(m,times,sensor,yes,no){
  m.add('drone','robot',0,1,1.8,true);
  const test={close:'near("drone",4)',moving:'abs(dx)+abs(dz)>0.1',even:'loops==2',left:'x<ox("drone")'};
  const animate={bounce:'lift("drone",abs(sin(t*4))*2);',grow:'resize("drone",1.6);',
    spin:'turn("drone",t*5);',shrink:'resize("drone",0.6);',wave:'lift("drone",1+sin(t*2));'};
  m.during('lift("drone",0);resize("drone",1);turn("drone",0);if('+test[sensor]+'){'+animate[yes]+'}else{'+animate[no]+'}',true);
  const again='if(loops<'+times+'&&near("drone",2)){loops+=1;move("drone",ox("part0")+(loops==2?12:2),oz("part0")+loops*4);}';
  m.visit('drone','Коснись дрона · повторов: '+times,'hide("drone");loops=0;',false,2,
    'near("drone",2)&&loops=='+times,0,again,times);
}

export function buildRule(m,[kind,count,effect,times,sensor,yes,no]){
  const prompt={star:'Собери звезду',key:'Подбери ключ',pad:'Встань на плиту',crystal:'Зажги кристалл',
    coin:'Подбери монету',shell:'Найди ракушку',battery:'Заряди батарею'};
  const model={portal:'ring',friend:'buddy',guard:'robot',light:'lamp',ball:'ball',pup:'pup',boat:'beam'};
  const encounter=bosses.includes(effect);
  if(!encounter)m.add(effect,model[effect],0,11,effect==='guard'?3:2.4,true);
  for(let i=0;i<count;i++){
    const id='part'+i;
    m.add(id,kind,i%2?7:-7,i*4,kind==='pad'?3:1.6);
    const finish=i===count-1?'show("'+effect+'");'+(encounter?'show("base");':'')+(times?'loops=1;show("drone");':''):'';
    const change=kind==='crystal'?'lift("'+id+'",3);':'hide("'+id+'");';
    m.visit(id,prompt[kind]+' · '+(i+1)+' из '+count,change+finish,kind!=='pad');
  }
  if(times)drone(m,times,sensor,yes,no);
  if(encounter)boss(m,effect,true);
  else if(effect==='ball'){
    m.add('goal','goal',0,17,4);
    m.visit('ball','Подойди к мячу и пробей по воротам!','jump(6);',true,2,'touch("ball","goal",1.4)',2,
      'if(near("ball",2)&&action){kick("ball",ox("goal"),oz("goal"),14);}');
  }else if(effect==='pup'){
    m.add('hoop','ring',7,17,3);
    m.visit('pup','Позови щенка к кольцу.');
    m.during('follow("pup",1,7);',true);
    m.visit('hoop','Дождись щенка у кольца.','lift("pup",1.5);jump(8);',false,2,'near("hoop",2)&&touch("pup","hoop",3)',2);
  }else if(effect==='boat'){
    m.add('pier','flag_blue',0,18,3);
    m.visit('boat','Разверни мост к флагу.','resize("boat",2);turn("boat",1.57);');
    m.visit('pier','Доберись до синего флага.','jump(7);',false);
  }
  else if(effect==='portal'){
    m.add('exit','flag_blue',9,17,2,true);
    m.visit('portal','Войди в открывшийся портал.','show("exit");teleport(ox("exit"),oz("exit"));',false);
    m.visit('exit','Подними синий флаг.');
  }else if(effect==='friend'){
    m.add('home','tent',-9,15,4);
    m.visit('friend','Позови друга в поход.');
    m.during('escort("friend",1);',true);
    m.visit('home','Приведи друга в лагерь.','',false,2,'near("home",2)&&touch("friend","home",4)',.8);
  }else if(effect==='guard'){
    m.add('shield','pad',10,17,3);
    m.during('seek("guard",x,z,'+m.speed+');',true);
    m.visit('shield','Заведи стража на плиту и дождись его.','resize("guard",0.5);',false,2,'near("shield",2)&&touch("guard","shield",3)',12);
  }else{
    m.add('spark','star',0,11,2,true);
    m.visit('light','Подними огонь над маяком.','show("spark");lift("spark",4);');
  }
}
