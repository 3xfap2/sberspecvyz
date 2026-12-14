import {boss} from './adventures.mjs';
// Only these data values cross the draft boundary. No Blockly XML or JS is run.
export const triggers={star:'соберу звёзды',key:'найду ключи',pad:'наступлю на плиты',crystal:'зажгу кристаллы'};
export const effects={portal:'открыть портал',friend:'позвать друга',guard:'заманить робота',light:'включить маяк',
  frost:'вызвать ледяного стража',giant:'вызвать великана',storm:'позвать духа грозы'};
const bosses=['frost','giant','storm'];
export function readRules(value){
  if(!Array.isArray(value)||!value.length||value.length>3)throw Error('Соедини от одной до трёх пар блоков.');
  if(value.filter(row=>bosses.includes(row?.[2])).length>1)throw Error('Оставь одного босса. Для других правил выбери портал, друга, робота или маяк.');
  return value.map(row=>{
    if(!Array.isArray(row)||row.length!==3||typeof row[0]!=='string'||!Object.hasOwn(triggers,row[0])||
       ![1,2,3,4].includes(row[1])||typeof row[2]!=='string'||!Object.hasOwn(effects,row[2]))throw Error('Проверь условия и действия.');
    return [...row];
  });
}

export function buildRule(m,[kind,count,effect]){
  const prompt={star:'Собери звезду',key:'Подбери ключ',pad:'Встань на плиту',crystal:'Зажги кристалл'};
  const model={portal:'ring',friend:'buddy',guard:'robot',light:'lamp'};
  const encounter=bosses.includes(effect);
  if(!encounter)m.add(effect,model[effect],0,11,effect==='guard'?3:2.4,true);
  for(let i=0;i<count;i++){
    const id='part'+i;
    m.add(id,kind,i%2?7:-7,i*4,kind==='pad'?3:1.6);
    const finish=i===count-1?'show("'+effect+'");'+(encounter?'show("base");':''):'';
    const change=kind==='crystal'?'lift("'+id+'",3);':'hide("'+id+'");';
    m.visit(id,prompt[kind]+' · '+(i+1)+' из '+count,change+finish,kind!=='pad');
  }
  if(encounter)boss(m,effect,true);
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
