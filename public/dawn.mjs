// Saved Astra adventure. Two lift arcs capped at 12 m. Optional conversations added locally.
export default {
  clockTown: true,
  cast: {mira:"hero_artist",lev:"hero_farmer",asya:"hero_princess"},
  "title": "Часовщица и тайна тринадцатого удара",
  "story": "В городе остановилось утро. Юная часовщица и робот Тик отправляются через четыре квартала чинить часы и раскрывать секрет пропавшего солнца.",
  "theme": "forest",
  "hero": "builder",
  "item": "star",
  "mission": "collect",
  "count": 2,
  "obstacles": 0,
  "speed": 3,
  "mode": "quest",
  "world": {
    "seed": 3722161841,
    "biome": "city",
    "landmark": "none",
    "time": "dusk",
    "weather": "clear",
    "route": "straight",
    "layout": "scattered",
    "terrain": "hills"
  },
  "difficulty": "normal",
  "program": {
    "v": 1,
    "code": "let q=0;\nlet p=0;\nlet a=0;\nlet b=0;\nlet c=0;\nlet f=0;\nlet u=0;\nlet v=0;\nfunction setup(){\narena(60);\nspawn(\"tik\",\"robot\",-2,0,1.3);\nspawn(\"mira\",\"buddy\",-30,40,1.7);\nspawn(\"key\",\"key\",-30,-20,1.8);\nspawn(\"lev\",\"buddy\",10,-50,1.6);\nspawn(\"wheel\",\"ring\",10,10,2.2);\nspawn(\"asya\",\"buddy\",50,40,1.5);\nspawn(\"book\",\"furniture_book_single\",-10,40,2);\nspawn(\"west\",\"building_tower_A_blue\",-50,10,5);\nspawn(\"spring\",\"ring\",-50,-50,2);\nspawn(\"south\",\"building_tower_B_red\",-20,-10,5);\nspawn(\"pend\",\"crystal\",20,20,2);\nspawn(\"east\",\"building_tower_A_blue\",20,-40,5);\nspawn(\"lock\",\"key\",50,0,2);\nspawn(\"heart\",\"crystal\",10,30,2.2);\nspawn(\"clock\",\"ring\",-30,0,3.5);\nspawn(\"spire\",\"building_tower_B_red\",-30,6,6.5);\nspawn(\"dial\",\"ring\",-30,3,3);\nlift(\"dial\",3.85);\nspawn(\"hand\",\"key\",-30,2.5,1.5);\nhide(\"hand\");\nspawn(\"sun\",\"star\",-30,10,6);\nhide(\"sun\");\nspawn(\"ray1\",\"star\",-36,6,1.5);\nspawn(\"ray2\",\"star\",-24,6,1.5);\nspawn(\"ray3\",\"star\",-30,8,1.7);\nhide(\"ray1\");\nhide(\"ray2\");\nhide(\"ray3\");\nspawn(\"g1\",\"pad\",-35,-30,2.8);\nspawn(\"g2\",\"pad\",0,5,2.8);\nspawn(\"g3\",\"pad\",20,-10,2.8);\nhide(\"g1\");\nhide(\"g2\");\nhide(\"g3\");\nspawn(\"w1\",\"ring\",-50,9,1.8);\nspawn(\"w2\",\"ring\",-20,-11,1.8);\nspawn(\"w3\",\"ring\",20,-41,1.8);\nlift(\"w1\",3.5);\nlift(\"w2\",3.5);\nlift(\"w3\",3.5);\nspawn(\"n1\",\"building_home_A_blue\",-42,48,5);\nspawn(\"n2\",\"building_home_A_blue\",-18,52,4);\nspawn(\"n3\",\"building_watermill_blue\",-53,34,6);\nspawn(\"n4\",\"building_home_A_blue\",-8,26,4);\nspawn(\"n5\",\"tree\",-39,33,3.5);\nspawn(\"n6\",\"tree\",-22,47,3);\nspawn(\"n7\",\"tree\",-55,22,4);\nspawn(\"n8\",\"lamp\",-33,40,2);\nspawn(\"n9\",\"lamp\",-7,40,2);\nspawn(\"s1\",\"building_market_red\",-44,-38,6);\nspawn(\"s2\",\"building_home_A_red\",-21,-48,5);\nspawn(\"s3\",\"building_market_red\",-9,-32,5);\nspawn(\"s4\",\"building_home_A_red\",-53,-17,4);\nspawn(\"s5\",\"tree\",-41,-54,3);\nspawn(\"s6\",\"lamp\",-47,-50,2);\nspawn(\"s7\",\"lamp\",-33,-20,2);\nspawn(\"s8\",\"tree\",-10,-16,3);\nspawn(\"e1\",\"building_windmill_red\",37,-48,6);\nspawn(\"e2\",\"building_home_A_red\",53,-31,4.5);\nspawn(\"e3\",\"building_windmill_red\",33,-19,5);\nspawn(\"e4\",\"building_home_A_red\",5,-27,4);\nspawn(\"e5\",\"tree\",47,-51,4);\nspawn(\"e6\",\"tree\",55,-13,3);\nspawn(\"e7\",\"lamp\",13,-50,2);\nspawn(\"e8\",\"lamp\",47,0,2);\nspawn(\"h1\",\"building_castle_blue\",36,53,7);\nspawn(\"h2\",\"building_home_A_blue\",54,25,5);\nspawn(\"h3\",\"building_home_A_blue\",29,10,4);\nspawn(\"h4\",\"tree\",43,31,4);\nspawn(\"h5\",\"tree\",17,49,3);\nspawn(\"h6\",\"tree\",54,52,3.5);\nspawn(\"h7\",\"lamp\",47,40,2);\nspawn(\"h8\",\"lamp\",13,30,2);\nspawn(\"l1\",\"lamp\",-35,0,2.3);\nspawn(\"l2\",\"lamp\",-25,0,2.3);\nspawn(\"l3\",\"lamp\",-5,1,2);\nspawn(\"l4\",\"lamp\",5,1,2);\nspawn(\"spark\",\"star\",-2,0,0.8);\nhide(\"spark\");\nfocus(\"mira\");\nhint(\"Тик: «Часовщица, утро пропало! К Мире в Синий квартал. Нажми E рядом»\");\n}\nfunction tick(){\nif(q<14){follow(\"tik\",1.7,8);}\nif(q==3){turn(\"wheel\",t*2);}\nif(q>=7){turn(\"w1\",t*2);}\nif(q>=9){turn(\"w2\",0-t*2);}\nif(q>=11){turn(\"w3\",t*3);}\nif(q>=4&&q<7){move(\"wheel\",ox(\"tik\"),oz(\"tik\"));lift(\"wheel\",2);turn(\"wheel\",t*3);}\nif(q==8){move(\"spring\",ox(\"tik\"),oz(\"tik\"));lift(\"spring\",2);turn(\"spring\",t*4);}\nif(q==10){move(\"pend\",ox(\"tik\"),oz(\"tik\"));lift(\"pend\",2+sin(t*4)*0.3);}\nif(q==8&&a==0&&near(\"g1\",3)){a=1;hide(\"g1\");focus(\"south\");hint(\"Тик: «Пружина натянута! E у красной башни — закрепить её»\");}\nif(q==9&&b==0&&near(\"g2\",3)){b=1;hide(\"g2\");focus(\"pend\");hint(\"Тик: «Поймала ритм! E у кристалла — настроить маятник»\");}\nif(q==10&&c==0&&near(\"g3\",3)){c=1;hide(\"g3\");focus(\"east\");hint(\"Тик: «Маятник держит ритм. E у восточных часов — установить»\");}\nif(q==12){turn(\"heart\",t*2);lift(\"heart\",1+sin(t*3)*0.35);}\nif(q==13){move(\"spark\",ox(\"tik\"),oz(\"tik\"));lift(\"spark\",2.3);turn(\"spark\",t*4);}\np=q;\nif(action){\nif(q==0&&near(\"mira\",3)){q=1;focus(\"key\");hint(\"Мира: «Я слышала тринадцать ударов! На Медном рынке остался ключ. E — взять»\");}\nelse if(q==1&&near(\"key\",3)){q=2;hide(\"key\");focus(\"lev\");hint(\"Тик: «На ключе выпилена луна. Спроси Льва в квартале Мельниц — E»\");}\nelse if(q==2&&near(\"lev\",3)){q=3;focus(\"wheel\");hint(\"Лев: «Ключ от часов! Кто-то вынул колесо. Оно на площади. E — снять стопор»\");}\nelse if(q==3&&near(\"wheel\",3)){q=4;focus(\"asya\");hint(\"Тик: «Колесо у меня! В Звёздных садах Ася видела ночного гостя. E»\");}\nelse if(q==4&&near(\"asya\",3)){q=5;focus(\"book\");hint(\"Ася: «Он был маленький, железный... Как Тик! Читай дневник у канала — E»\");}\nelse if(q==5&&near(\"book\",3)){q=6;focus(\"west\");hint(\"Дневник: «Три башни будят солнце». E у западной башни — вставить колесо\");}\nelse if(q==6&&near(\"west\",4)){q=7;hide(\"wheel\");focus(\"spring\");hint(\"Тик: «Первый удар! Найди заводную пружину за рынком. E — подцепить»\");}\nelse if(q==7&&near(\"spring\",3)){q=8;show(\"g1\");focus(\"g1\");hint(\"Тик: «Проведи пружину через светлый круг по пути к красной башне!»\");}\nelse if(q==8&&a==1&&near(\"south\",4)){q=9;hide(\"spring\");show(\"g2\");focus(\"g2\");hint(\"Тик: «Второй удар! Пройди через круг на площади, чтобы поймать ритм»\");}\nelse if(q==9&&b==1&&near(\"pend\",3)){q=10;show(\"g3\");focus(\"g3\");hint(\"Тик: «Неси маятник через круг к восточной башне. Я держу его ровно!»\");}\nelse if(q==10&&c==1&&near(\"east\",4)){q=11;hide(\"pend\");focus(\"lock\");hint(\"Тик: «Третий удар! Вспомнил тайник у мельниц. E — повернуть лунный ключ»\");}\nelse if(q==11&&near(\"lock\",3)){q=12;hide(\"lock\");focus(\"heart\");hint(\"Тик: «Я сам остановил часы... В саду кто-то пищал! E — открыть кристалл»\");}\nelse if(q==12&&near(\"heart\",3)){q=13;hide(\"heart\");show(\"spark\");focus(\"clock\");hint(\"Искорка: «Я новое Солнце! Тик спас меня из шестерёнок. E — заведи главные часы»\");}\nelse if(q==13&&near(\"clock\",3)){q=14;hide(\"spark\");show(\"sun\");show(\"ray1\");show(\"ray2\");show(\"ray3\");focus(\"sun\");hint(\"Тик: «Смотри! Тринадцатый удар — это первый смех нового Солнца!»\");}\n}\nif(q>p){score(q);}\nif(q==14){f+=dt;u=min(1,f/4);v=f*2;hide(\"clock\");lift(\"sun\",1+u*8.6);resize(\"sun\",0.15+u*.88);turn(\"sun\",f);move(\"ray1\",-30+cos(v)*6,6+sin(v)*3);move(\"ray2\",-30-cos(v)*6,6-sin(v)*3);lift(\"ray1\",2+u*7);lift(\"ray2\",2+u*7);lift(\"ray3\",3+u*7.7);seek(\"tik\",-28,0,5);if(f>5){q=15;win(\"Рассвет вернулся! Ты починила часы и помогла Тику подарить городу новое Солнце!\");}}\n}",
    "test": [
      {
        "to": "mira",
        "press": true,
        "wait": 0
      },
      {
        "to": "key",
        "press": true,
        "wait": 0
      },
      {
        "to": "lev",
        "press": true,
        "wait": 0
      },
      {
        "to": "wheel",
        "press": true,
        "wait": 0
      },
      {
        "to": "asya",
        "press": true,
        "wait": 0
      },
      {
        "to": "book",
        "press": true,
        "wait": 0
      },
      {
        "to": "west",
        "press": true,
        "wait": 0
      },
      {
        "to": "spring",
        "press": true,
        "wait": 0
      },
      {
        "to": "g1",
        "press": false,
        "wait": 0
      },
      {
        "to": "south",
        "press": true,
        "wait": 0
      },
      {
        "to": "g2",
        "press": false,
        "wait": 0
      },
      {
        "to": "pend",
        "press": true,
        "wait": 0
      },
      {
        "to": "g3",
        "press": false,
        "wait": 0
      },
      {
        "to": "east",
        "press": true,
        "wait": 0
      },
      {
        "to": "lock",
        "press": true,
        "wait": 0
      },
      {
        "to": "heart",
        "press": true,
        "wait": 0
      },
      {
        "to": "clock",
        "press": true,
        "wait": 5.5
      }
    ]
  },
  "template": "program",
  "dialogue": {
    "mira": [
      "Мира",
      "Все часы в городе пробили полночь. А потом раздался ещё один удар.",
      "Откуда он донёсся?",
      "Из лавки на Медном рынке. Там я нашла следы крошечных железных ног."
    ],
    "lev": [
      "Лев",
      "Видишь луну на ключе? В старину её ставили на часах, которые будят солнце.",
      "Зачем вынимать колесо?",
      "Чтобы остановить время. Прислушайся, на площади всё ещё тикает одна шестерёнка."
    ],
    "asya": [
      "Ася",
      "Ночной гость дрожал и просил остановить часы. Из башни доносился чей-то писк.",
      "Тик, ты что-то скрываешь?",
      "Тик тихо звякнул. Из его кармана выпала страница дневника с рисунком трёх башен."
    ]
  }
};
