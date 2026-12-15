import {writeGame} from '../../forge.mjs'
import assert from 'node:assert/strict'

// Fixed, original examples for an offline contract test. No network request.
export const stories=[
  {
    prompt:'На Луне найди семечко и вырасти светящийся сад.',
    title:'Лунный сад',theme:'space',hero:'robot',story:'Найди семечко, наполни лейку и вырасти звёздное дерево.',
    code:`let stage=0;
function setup(){
 spawn("seed","star",-5,3,1);
 spawn("water","crystal",2,7,1);
 spawn("garden","ring",6,1,2);
 spawn("sprout","tree",6,1,3);
 hide("sprout");focus("seed");hint("Подбери семечко в форме звезды.");
}
function tick(){
 if(stage==0 && near("seed",1)){
   stage=1;hide("seed");score(5);focus("water");hint("Набери воду у кристалла кнопкой действия.");
 }
 if(stage==1 && near("water",1) && action){
   stage=2;score(15);focus("garden");hint("Подойди к кольцу и посади дерево.");
 }
 if(stage==2 && near("garden",1) && action){
   stage=3;show("sprout");hide("garden");score(30);win("Лунный сад расцвёл!");
 }
}`,
    test:[{to:'seed',press:false,wait:0},{to:'water',press:true,wait:0},{to:'garden',press:true,wait:0}]
  },
  {
    prompt:'Доставь огонёк к маяку до прилива.',
    title:'До прилива',theme:'ocean',hero:'crab',story:'Подбери огонёк и зажги маяк до прихода волны.',
    code:`let carry=0;
function setup(){
 spawn("light","star",0,4,1);
 spawn("tower","ring",6,4,2);
 spawn("wave","ball",-3,12,2);
 focus("light");hint("Забери звезду и беги к маяку.");
}
function tick(){
 move("wave",-3,12-t*3);
 if(t>2.6)lose("Прилив пришёл раньше. Попробуем ещё раз?");
 if(carry==0 && near("light",1)){
   carry=1;hide("light");focus("tower");score(10);hint("Зажги маяк кнопкой действия.");
 }
 if(carry==1 && near("tower",1) && action){
   show("light");move("light",6,4);lift("light",3);score(25);win("Маяк светит!");
 }
}`,
    test:[{to:'light',press:false,wait:0},{to:'tower',press:true,wait:0}]
  }
]

export async function offlineGame({prompt,...data},missingSeparator=false){
  const sample=missingSeparator?{...data,code:data.code.replace('stage=1;hide','stage=1 hide')}:data
  if(missingSeparator)assert.notEqual(sample.code,data.code)
  const responses=[sample,{critical:'none',fixes:[],reason:'Локальный контроль формата'}]
  let calls=0
  const game=await writeGame({
    prompt,current:null,difficulty:'normal',key:'offline',model:'fixture',router:{timeout:2000,retries:0},
    fetcher:async(_url,options)=>{
      const input=JSON.parse(JSON.parse(options.body).messages[1].content)
      if(calls===1)assert.equal(input.game.program.code,data.code)
      calls++
      return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(responses.shift())}}]})
    }
  })
  assert.ok(game)
  assert.equal(calls,2)
  assert.equal(game.program.code,data.code)
  return game
}
