// Edited demonstration based on the robot trampoline playtest. Parsed by the bounded game interpreter.
export default {
  "title": "РобоМарс: шоколадные прыжки",
  "story": "На Марсе разрядился космопорт! Достань три воздушные шоколадки, превратись в машинку и помоги друзьям зарядить станцию для полёта домой.",
  "theme": "space",
  "hero": "robot",
  "item": "star",
  "mission": "collect",
  "count": 2,
  "obstacles": 0,
  "speed": 3,
  "mode": "quest",
  "world": {
    "seed": 45711,
    "biome": "desert",
    "landmark": "none",
    "time": "day",
    "weather": "clear",
    "route": "winding",
    "layout": "trail",
    "terrain": "hills"
  },
  "difficulty": "normal",
  "program": {
    "v": 1,
    "code": "let p=0;let j=0;let car=0;let a=0;let u=0;let v=0;let b=0;let c=0;let f=0;let g=0;let h=0;function setup(){arena(48);spawn(\"jumpa\",\"pad\",-14,14,3.5);spawn(\"jumpb\",\"pad\",17,29,3.5);spawn(\"jumpc\",\"pad\",35,1,3.5);spawn(\"choca\",\"box\",-14,14,1.25);spawn(\"chocb\",\"box\",17,29,1.25);spawn(\"chocc\",\"box\",35,1,1.25);spawn(\"ra\",\"ring\",-14,14,2.4);spawn(\"rb\",\"ring\",17,29,2.4);spawn(\"rc\",\"ring\",35,1,2.4);lift(\"choca\",3.5);lift(\"chocb\",3.7);lift(\"chocc\",3.9);lift(\"ra\",3.5);lift(\"rb\",3.7);lift(\"rc\",3.9);spawn(\"garage\",\"space_cargodepot_a\",28,-20,4);spawn(\"switch\",\"pad\",23,-18,2.8);spawn(\"vehicle\",\"space_spacetruck\",0,0,2.2);hide(\"vehicle\");spawn(\"friend1\",\"robot\",-9,-35,1.5);spawn(\"friend2\",\"robot\",-37,-9,1.5);spawn(\"bat1\",\"battery\",-35,-32,1.6);spawn(\"bat2\",\"battery\",-32,27,1.6);spawn(\"port1\",\"pad\",-6,-12,2.6);spawn(\"port2\",\"pad\",7,-12,2.6);spawn(\"base\",\"space_basemodule_a\",0,-19,5);spawn(\"roof\",\"space_roofmodule_solarpanels\",0,-19,3.5);lift(\"roof\",3);spawn(\"lamp1\",\"space_lights\",-6,-15,1.6);spawn(\"lamp2\",\"space_lights\",7,-15,1.6);spawn(\"power1\",\"beam\",-6,-12,2);spawn(\"power2\",\"beam\",7,-12,2);hide(\"power1\");hide(\"power2\");spawn(\"ship\",\"space_lander_base\",13,10,5);spawn(\"start\",\"pad\",8,8,2.5);spawn(\"rock1\",\"space_rocks_a\",-23,4,4);spawn(\"rock2\",\"space_rocks_a\",-39,14,3.5);spawn(\"rock3\",\"space_rocks_a\",-4,34,4.5);spawn(\"rock4\",\"space_rocks_a\",32,34,4);spawn(\"rock5\",\"space_rocks_a\",42,-14,3.5);spawn(\"rock6\",\"space_rocks_a\",14,-37,4);spawn(\"rock7\",\"space_rocks_a\",-20,-22,3);spawn(\"rock8\",\"space_rocks_a\",-42,-39,3);spawn(\"hill1\",\"space_terrain_tall\",-42,39,6);spawn(\"hill2\",\"space_terrain_tall\",42,42,6);spawn(\"hill3\",\"space_terrain_tall\",39,-39,6);spawn(\"cargo\",\"space_cargo_a\",-12,-39,2.5);spawn(\"cargo2\",\"space_cargo_a\",-41,-6,2.5);spawn(\"lighta\",\"space_lights\",-18,14,1.5);spawn(\"lightb\",\"space_lights\",21,29,1.5);spawn(\"lightc\",\"space_lights\",39,1,1.5);spawn(\"star1\",\"star\",-14,14,0.65);spawn(\"star2\",\"star\",17,29,0.65);spawn(\"star3\",\"star\",35,1,0.65);lift(\"star1\",5);lift(\"star2\",5.2);lift(\"star3\",5.4);hint(\"Первый батут! Встань в центр и нажми действие — прыгни за шоколадкой!\");focus(\"jumpa\");}function tick(){turn(\"ra\",t*2);turn(\"rb\",t*2);turn(\"rc\",t*2);turn(\"star1\",t*3);turn(\"star2\",t*3);turn(\"star3\",t*3);if(j>0){j-=dt;}if(p==0){if(near(\"jumpa\",2)&&action&&y<0.3){jump(13);j=1.3;}if(j>0&&y>2.4&&near(\"jumpa\",2.3)){hide(\"choca\");hide(\"ra\");hide(\"star1\");score(10);p=1;j=0;focus(\"jumpb\");hint(\"Шоколадка 1 из 3! На втором батуте нажми действие и взлети ещё выше!\");}}else if(p==1){if(near(\"jumpb\",2)&&action&&y<0.3){jump(13);j=1.3;}if(j>0&&y>2.7&&near(\"jumpb\",2.3)){hide(\"chocb\");hide(\"rb\");hide(\"star2\");score(10);p=2;j=0;focus(\"jumpc\");hint(\"Уже две! На третьем батуте нажми действие. Не сходи с него в прыжке!\");}}else if(p==2){if(near(\"jumpc\",2)&&action&&y<0.3){jump(13);j=1.3;}if(j>0&&y>2.9&&near(\"jumpc\",2.3)){hide(\"chocc\");hide(\"rc\");hide(\"star3\");score(10);p=3;j=0;focus(\"switch\");hint(\"Три шоколадки дадут энергию колёсам! К площадке гаража — нажми действие.\");}}else if(p==3&&near(\"switch\",2.4)&&action){car=1;show(\"vehicle\");score(15);p=4;focus(\"friend1\");hint(\"Ты робот-машинка! Подъедь к другу Пиксу и нажми действие.\");}else if(p==4&&near(\"friend1\",2.5)&&action){f=1;p=5;score(10);focus(\"bat1\");hint(\"Пикс с тобой! Подъедь к батарее у камней и нажми действие для погрузки.\");}else if(p==5&&near(\"bat1\",2.5)&&action){b=1;p=6;score(10);focus(\"port1\");hint(\"Вези батарею к левому разъёму станции. Нажми действие, чтобы подключить.\");}else if(p==6&&near(\"port1\",2.5)&&action){b=0;move(\"bat1\",-6,-12);lift(\"bat1\",0.3);show(\"power1\");score(20);p=7;focus(\"friend2\");hint(\"Станция заряжена наполовину! Найди робота Искру и нажми действие.\");}else if(p==7&&near(\"friend2\",2.5)&&action){g=1;p=8;score(10);focus(\"bat2\");hint(\"Искра знает путь! Забери вторую батарею на севере — нажми действие.\");}else if(p==8&&near(\"bat2\",2.5)&&action){c=1;p=9;score(10);focus(\"port2\");hint(\"Теперь к правому разъёму! Нажми действие, чтобы вставить батарею.\");}else if(p==9&&near(\"port2\",2.5)&&action){c=0;move(\"bat2\",7,-12);lift(\"bat2\",0.3);show(\"power2\");score(20);p=10;focus(\"start\");hint(\"Обе батареи на месте! Езжай к кораблю и нажми действие для превращения.\");}else if(p==10&&near(\"start\",2.5)&&action){car=0;hide(\"vehicle\");p=11;score(15);focus(\"ship\");hint(\"Друзья готовы! Подойди к кораблю и нажми действие для проверки питания.\");}else if(p==11&&near(\"ship\",3.5)&&action){p=12;score(20);win(\"Отличная работа! Зажги огни и запусти ракету!\");}if(car==1){if(abs(dx)+abs(dz)>0.01){if(abs(dx)>abs(dz)){if(dx>0){a=1.57;}else{a=-1.57;}}else{if(dz>0){a=0;}else{a=3.14;}}}u=sin(a);v=cos(a);move(\"vehicle\",x,z);turn(\"vehicle\",a);lift(\"vehicle\",0.25);if(b==1){move(\"bat1\",x-u,z-v);lift(\"bat1\",1.1);}if(c==1){move(\"bat2\",x-u,z-v);lift(\"bat2\",1.1);}}if(f==1){escort(\"friend1\",-1);}if(g==1){escort(\"friend2\",1);}if(p>=7){lift(\"power1\",0.6+0.3*sin(t*4));}if(p>=10){lift(\"power2\",0.6+0.3*sin(t*4));}}",
    "test": [
      {
        "to": "jumpa",
        "press": true,
        "wait": 1.4
      },
      {
        "to": "jumpb",
        "press": true,
        "wait": 1.4
      },
      {
        "to": "jumpc",
        "press": true,
        "wait": 1.4
      },
      {
        "to": "switch",
        "press": true,
        "wait": 0
      },
      {
        "to": "friend1",
        "press": true,
        "wait": 0
      },
      {
        "to": "bat1",
        "press": true,
        "wait": 0
      },
      {
        "to": "port1",
        "press": true,
        "wait": 0
      },
      {
        "to": "friend2",
        "press": true,
        "wait": 0
      },
      {
        "to": "bat2",
        "press": true,
        "wait": 0
      },
      {
        "to": "port2",
        "press": true,
        "wait": 0
      },
      {
        "to": "start",
        "press": true,
        "wait": 0
      },
      {
        "to": "ship",
        "press": true,
        "wait": 0
      }
    ]
  },
  "template": "program",
  "stages": [
    {
      "tasks": [
        "solar",
        "lantern",
        "rescue"
      ],
      "story": "Включи панели, зажги огни космопорта и проводи друзей к ракете.",
      "time": "dusk",
      "weather": "clear"
    }
  ],
  "season": "campaign"
};
