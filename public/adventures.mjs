// Only catalogue constants go into the game interpreter. User text selects a route.
export const adventures={};
function add(id,label,pattern,hero,goal,story,build){
  adventures[id]={label,pattern,hero,goal,story,build};
}

// Each family has four supporting activities. The season planner excludes tasks
// already requested by the player before picking the next district.
export const districts=[
  ['Спорт','football parking slalom relay curling bowling golf hurdles hoops sprint','melody lantern traffic garden'],
  ['Мастерская','bridge town raft mill pottery books tower robotfix fountain camp','bridge solar town delivery'],
  ['Природа','garden pets clinic chase nest hatch flock beehive orchard fireflies beaver watering','garden pets bridge town'],
  ['Кухня','pizza cafe burger soup salad picnic bakery market juice dishes','garden pizza delivery cafe'],
  ['Космос','rescue solar orbit rover launch comet drill docking eclipse gravity','solar rescue lantern maze'],
  ['Экспедиции','detective fish trade lighthouse volcano pearl tide treasure fossil glacier canyon dive geyser','lighthouse trade fish rescue'],
  ['Загадки','maze lantern melody cipher mirrors echo clock scales portal freeze giant frost storm','lantern maze melody bridge'],
  ['Город','delivery traffic rail crane recycle library theater blackout','traffic delivery parking town']
];

function carry(m,id){
  m.during(`move("${id}",x,z);lift("${id}",1.9);`,true);
}
function hold(m,id,label,seconds,effect=''){
  m.visit(id,label,effect,false,2,`near("${id}",2)&&t>=ready+${seconds}`,seconds+.2,
    `if(!near("${id}",2)){ready=t;}`);
}
function escort(m,id,target,label,gap=1){
  m.during(`escort("${id}",${gap});`,true);
  m.visit(target,label,'',false,2,`near("${target}",2)&&touch("${id}","${target}",3.8)`,.65);
}
function swing(m,id,anchor,amplitude,speed){
  m.during(`move("${id}",ox("${anchor}")+${amplitude}*sin(t*${speed}),oz("${id}"));`,true);
}
function gate(m,id,label,effect=''){
  m.visit(id,label,effect,false,2,`near("${id}",2)&&sin(t*2)>0`,1.85,
    `lift("${id}",1+sin(t*2));`);
}
function strike(m,id,target,speed,label,effect){
  m.visit(id,label,effect,true,2,`touch("${id}","${target}",1.6)`,2,
    `if(near("${id}",2)&&action){kick("${id}",ox("${target}"),oz("${target}"),${speed});}`);
}
function circuit(m,points,model,verb){
  points.forEach(([x,z],i)=>{
    const id='post'+i;
    m.add(id,model,x,z,2);
    m.visit(id,`${verb} · ${i+1} из ${points.length}.`,`resize("${id}",0.4);`,false,1.6);
  });
}

add('slalom','Слалом',/слалом/iu,'racer','пройди слалом','Огибай флаги по очереди. На поворотах держись ближе к древку.',m=>{
  circuit(m,[[-8,0],[7,4],[-6,9],[8,14],[0,19]],'flag_blue','К следующему синему флагу');
});
add('relay','Эстафета',/эстафет/iu,'footballer','передай эстафету','Команда ждёт на повороте. Донеси знак и передай его напарнику.',m=>{
  m.add('baton','crystal',-8,0,1.3);m.add('runner','buddy',8,7,2);m.add('line','flag_red',-6,17,3);
  m.visit('baton','Возьми кристалл команды.');carry(m,'baton');
  m.visit('runner','Передай кристалл напарнику.','hide("baton");');
  m.during('seek("runner",ox("line"),oz("line"),4);');
  m.visit('line','Встреть напарника на финише.','',false,2,'near("line",2)&&touch("runner","line",2)',3);
});
add('curling','Кёрлинг',/к[её]рлинг/iu,'explorer','выиграй кёрлинг','Два камня и две мишени. Подкати каждый камень к своему кольцу.',m=>{
  for(const [i,x] of [[0,-6],[1,6]]){
    m.add('stone'+i,'rock',x,1,1.3);m.add('end'+i,'ring',x,13,3);
    strike(m,'stone'+i,'end'+i,12,'Толкни камень к кольцу.','hide("stone'+i+'");resize("end'+i+'",0.5);');
  }
  m.add('cup','star',0,17,2);m.visit('cup','Забери звезду ледовой лиги.');
});
add('bowling','Боулинг',/боулинг|сбей кегл/iu,'footballer','сбей кегли','Две дорожки. Сбей кегли и зафиксируй результат у флага.',m=>{
  for(const [i,x] of [[0,5],[1,-5]]){
    m.add('orb'+i,'ball',x,0,1.6);
    for(let j=0;j<3;j++)m.add('pin'+i+j,'box',x+j-1,12,1.7);
    strike(m,'orb'+i,'pin'+i+'1',15,'Прокати шар по дорожке.',[0,1,2].map(j=>'hide("pin'+i+j+'");').join(''));
  }
  m.add('board','flag_blue',0,17,2);m.visit('board','Зафиксируй два страйка у флага.');
});
add('golf','Мини-гольф',/гольф/iu,'explorer','пройди мини-гольф','На лужайке три лунки. Следующий мяч ждёт рядом с флажком.',m=>{
  const path=[[-8,0],[4,4],[-5,12],[8,17]];
  for(let i=0;i<3;i++){
    m.add('orb'+i,'ball',...path[i],1,i>0);m.add('hole'+i,'ring',...path[i+1],2);
    strike(m,'orb'+i,'hole'+i,14,'Отправь мяч в кольцо '+(i+1)+'.','hide("orb'+i+'");hide("hole'+i+'");'+(i<2?'show("orb'+(i+1)+'");':''));
  }
});
add('hurdles','Бег с барьерами',/барьер|прыжк.{0,10}планк/iu,'footballer','перепрыгни барьеры','Разбегись до каждой отметки и нажми действие для прыжка.',m=>{
  for(let i=0;i<3;i++){
    m.add('bar'+i,'beam',0,i*7,3);
    m.visit('bar'+i,'У планки нажми действие и подпрыгни!','',true,2,'near("bar'+i+'",2)&&y>1',.55,'if(near("bar'+i+'",2)&&action){jump(8);}');
  }
  m.add('line','flag_red',0,19,3);m.visit('line','Беги до финиша.','',false);
});
add('hoops','Баскетбол',/баскетбол|мяч.{0,10}в кольцо/iu,'footballer','забрось мяч в кольцо','Двигайся между точками броска и попади в оба кольца.',m=>{
  for(let i=0;i<2;i++){
    const x=i?7:-7;
    m.add('shot'+i,'ball',x,0,1.3);m.add('rim'+i,'ring',x,10,3);m.start('lift("rim'+i+'",3);');
    m.visit('shot'+i,'Брось мяч с отметки.','ready=t;');
    m.during('seek("shot'+i+'",ox("rim'+i+'"),oz("rim'+i+'"),10);lift("shot'+i+'",3*min(1,t-ready)+2*sin(min(3.14,(t-ready)*3.14)));',true);
    m.visit('rim'+i,'Подбери мяч под кольцом.','hide("shot'+i+'");',true,2,'near("rim'+i+'",2)&&action&&touch("shot'+i+'","rim'+i+'",1)');
  }
});
add('sprint','Забег с роботом',/забег|бег наперегонки/iu,'racer','обгони робота','Начни забег у флага. Если робот успел первым, вернись на старт.',m=>{
  m.add('start','flag_blue',-9,-1,2);m.add('rival','robot',-8,-1,2);m.add('end','flag_red',10,16,3);
  m.visit('start','Дай старт забегу.','move("rival",ox("start")+1,oz("start"));');
  m.during('seek("rival",ox("end"),oz("end"),'+m.speed+');if(touch("rival","end",1)){move("rival",ox("start"),oz("start"));teleport(ox("start"),oz("start"));}',true);
  m.visit('end','Приди к красному флагу раньше робота!','',false,2);
  m.add('award','star',6,18,1.5,true);m.visit('end','Подними флаг победителя.','show("award");');
});

// Workshop. Parts are placed in world space so the result remains in the district.
add('raft','Собери плот',/(?<![а-яё])плот(?![а-яё])|(?:собер|сдела|постро|сплав).{0,14}плот(?!н)|на плоту/iu,'captain','спусти плот на воду','У переправы нет лодки. Собери плот и сплавься к флагу.',m=>{
  m.add('boat','pallet',0,4,3,true);m.add('end','flag_red',0,17,2);m.add('stream','water',0,10,7);
  for(let i=0;i<2;i++){
    m.add('log'+i,'resource_lumber',i?8:-8,i*5,2);
    m.visit('log'+i,'Подтащи брёвна к воде.','hide("log'+i+'");'+(i?'show("boat");':''));
  }
  m.visit('boat','Встань на плот и отчаль.','lift("boat",0.4);');
  m.during('seek("boat",ox("end"),oz("end"),5);teleport(ox("boat"),oz("boat"));');
  m.visit('end','Плыви до флага.','',false,2,'touch("boat","end",1.5)',3);
});
add('mill','Ветряная мельница',/мельниц/iu,'farmer','запусти мельницу','Поймай ветер и дождись, пока жернова перемелют зерно.',m=>{
  m.add('grain','sack',-9,1,2);m.add('mill','building_windmill_blue',5,9,5);m.add('vane','flag_red',10,1,2);
  m.visit('grain','Возьми зерно.');carry(m,'grain');m.visit('mill','Засыпь зерно в мельницу.','hide("grain");',true,3);
  gate(m,'vane','Подойди к флагу, когда ветер поднимет его.','ready=t;show("flour");');
  m.add('flour','sack',3,13,2,true);m.during('resize("flour",min(1.5,0.2+t-ready));');
  m.visit('flour','Забери мешок муки.');
});
add('pottery','Гончарный круг',/гончар|слепи.{0,8}(?:ваз|горш)/iu,'artist','слепи вазу','Глина пройдёт три стадии. Следи за вращением на круге.',m=>{
  m.add('clay','rock',9,0,2);m.add('wheel','pad',-4,9,3);m.add('vase','dungeon_bottle_a_green',-4,9,1,true);
  m.visit('clay','Разомни глину.','hide("clay");');m.visit('wheel','Раскрути круг.','show("vase");ready=t;');
  m.during('turn("vase",t*6);resize("vase",min(2.4,1+t-ready));',true);
  hold(m,'wheel','Стой у круга, пока ваза растёт.',1.5);
  m.visit('vase','Сними вазу с круга.','lift("vase",1);');
});
add('books','Переплёт книг',/перепл[её]т|собери книг/iu,'artist','переплети книгу','Ветер разбросал страницы. Собери их в книгу и верни на полку.',m=>{
  m.add('desk','pad',0,8,2);m.add('shelf','furniture_shelf_a_big',0,16,3);
  for(let i=0;i<2;i++){
    m.add('page'+i,'furniture_book_single',i?-9:9,i*9,1.3);
    swing(m,'page'+i,'desk',8,0.45);
    m.visit('page'+i,'Поймай лист на ветру.','hide("page'+i+'");');
  }
  m.visit('desk','Сшей страницы.','show("book");');m.add('book','furniture_book_set',0,8,1.5,true);carry(m,'book');
  m.visit('shelf','Верни книгу на полку.','move("book",ox("shelf"),oz("shelf"));');
});
add('tower','Построй башню',/стро.{0,12}башн|башн.{0,8}куб/iu,'builder','возведи башню','Башня растёт с каждым этажом. Поставь флаг наверху.',m=>{
  m.add('base','pad',0,9,4);m.add('flag','flag_blue',0,9,2,true);
  for(let i=0;i<3;i++){
    m.add('block'+i,'box',i===1?-8:8,i*7,2);
    m.visit('block'+i,'Поставь этаж '+(i+1)+' на основание.','move("block'+i+'",ox("base"),oz("base"));lift("block'+i+'",'+2*i+');');
  }
  m.visit('base','Водрузи флаг.','show("flag");lift("flag",6);');
});
add('robotfix','Почини робота',/чин.{0,9}робот|ремонт робот/iu,'builder','верни робота в строй','Механик, восстанови питание и проверь, как робот ходит.',m=>{
  m.add('unit','robot',0,7,2);m.add('power','battery',-9,-1,1.6);m.add('end','pad',10,16,3);
  m.start('resize("unit",0.6);');m.visit('power','Забери аккумулятор.');carry(m,'power');
  m.visit('unit','Подключи питание.','hide("power");resize("unit",1);');
  escort(m,'unit','end','Отведи робота на проверку.');m.visit('unit','Проверь прыжок робота.','lift("unit",1);');
});
add('fountain','Фонтан',/фонтан/iu,'builder','запусти фонтан','В парке пересох фонтан. Открой боковые краны и выровняй напор.',m=>{
  m.add('pool','water',0,8,4);
  for(let i=0;i<2;i++){
    const id='jet'+i;
    m.add('tap'+i,'bucket_empty',i?-9:9,7,2);m.add(id,'water',i?-1:1,8,1.5,true);
    m.visit('tap'+i,'Поверни вентиль.','show("'+id+'");');m.during('lift("'+id+'",2+sin(t*3+'+i+'));');
  }
  m.visit('pool','Отрегулируй напор.','lift("jet0",2);lift("jet1",2);');
});
add('camp','Разбей лагерь',/лагер[ьяе]|постав.{0,8}палатк/iu,'explorer','разбей лагерь','До темноты успей поставить палатку, зажечь лампу и позвать друга.',m=>{
  m.add('tent','tent',0,12,5);m.start('resize("tent",0.25);');m.add('friend','buddy',8,0,2);m.add('lantern','lamp',-4,10,1.5,true);
  for(let i=0;i<2;i++){
    m.add('peg'+i,'beam',i?6:-6,12,1.3);
    m.visit('peg'+i,'Закрепи растяжку палатки.','resize("tent",'+(i?1:.6)+');');
  }
  m.visit('tent','Включи свет у входа.','show("lantern");');m.visit('friend','Позови друга в лагерь.');
  escort(m,'friend','lantern','Вернитесь вместе к лампе.');
});

// Living things respond to distance, motion and time.
add('nest','Верни птенца в гнездо',/гнезд|гнёзд|птенц/iu,'explorer','спаси птенца','Подставь лестницу и подними птенца на дерево.',m=>{
  m.add('chick','chick',-8,1,1.5);m.add('tree','tree',6,10,5);m.add('ladder','ladder',-5,14,3);
  m.visit('ladder','Приставь лестницу к дереву.','move("ladder",ox("tree")-1,oz("tree"));');
  m.visit('chick','Осторожно возьми птенца.');carry(m,'chick');
  m.visit('tree','Посади его в гнездо.','move("chick",ox("tree"),oz("tree"));lift("chick",4);');
});
add('hatch','Вылупи дракончика',/инкубатор|вылуп|согре.{0,9}яйц/iu,'dragon','согрей яйцо','Для малыша важны тепло и забота. Не отходи от яйца до вылупления.',m=>{
  m.add('egg','egg',0,8,2);m.add('baby','chick',0,8,1.5,true);m.add('food','restaurant_crate_carrots',-8,16,2);
  m.visit('egg','Начни согревать яйцо.','ready=t;');m.during('turn("egg",0.4*sin(t*9));',true);
  hold(m,'egg','Постой у яйца две секунды.',2,'hide("egg");show("baby");');
  escort(m,'baby','food','Проводи малыша к морковке.');
});
add('flock','Собери стадо',/стадо|стада|пастух/iu,'farmer','собери стадо','Найди двух малышей и приведи их в загон одновременно.',m=>{
  m.add('gate','fence_wood_straight_gate',0,17,4);
  for(let i=0;i<2;i++){
    m.add('pet'+i,'pup',i?9:-9,i*6,1.4);
    m.visit('pet'+i,'Подзови малыша '+(i+1)+'.');m.during('escort("pet'+i+'",'+(i?1:-1)+');');
  }
  m.visit('gate','Зайди в загон вместе с обоими.','turn("gate",1.57);',false,2,'near("gate",2)&&touch("pet0","gate",4)&&touch("pet1","gate",4)',.8);
});
add('beehive','Пасека',/пасек|улей|пч[её]л/iu,'farmer','опыли цветы','Помоги пчёлам найти цветы. Перенеси пыльцу на лилии.',m=>{
  m.add('hive','barrel',-7,1,2);m.add('bee','coin',-7,1,.8);
  m.visit('hive','Позови пчёл.');m.during('move("bee",x+sin(t*4),z+cos(t*4));lift("bee",1.5);');
  for(let i=0;i<3;i++){
    m.add('lily'+i,'waterlily_A',i===1?-9:8,2+i*7,1.8);
    hold(m,'lily'+i,'Задержись над цветком до опыления.',.8,'resize("lily'+i+'",1.6);');
  }
});
add('orchard','Фруктовый сад',/фруктов.{0,6}сад|собер.{0,8}яблок/iu,'farmer','собери урожай','Потряси деревья и собери спелые плоды, когда они упадут.',m=>{
  for(let i=0;i<2;i++){
    const fruit='fruit'+i;
    m.add('tree'+i,'tree',i?9:-9,3+i*10,4);m.add(fruit,'ball',i?6:-6,3+i*10,1);
    m.start('lift("'+fruit+'",3);');m.visit('tree'+i,'Потряси дерево.','ready=t;');
    m.during('lift("'+fruit+'",max(0,3-4*(t-ready)));',true);
    m.visit(fruit,'Подойди к упавшему плоду.','hide("'+fruit+'");',false,2,'near("'+fruit+'",2)&&t>ready+0.7',1);
  }
});
add('fireflies','Светлячки',/светляч/iu,'wizard','поймай светлячков','Светлячки летают по кругу. Догони их и выпусти у дерева.',m=>{
  m.add('tree','tree',0,8,5);
  for(let i=0;i<3;i++){
    const id='bug'+i;
    m.add(id,'star',i*6-6,5,1.1);m.during('move("'+id+'",ox("tree")+6*sin(t*0.3+'+2*i+'),oz("tree")+6*cos(t*0.3+'+2*i+'));',true);
    m.visit(id,'Поймай светлячка '+(i+1)+'.','hide("'+id+'");');
  }
  m.visit('tree','Выпусти светлячков.','show("bug0");show("bug1");show("bug2");');
});
add('beaver','Бобровая плотина',/плотин|бобр/iu,'builder','перекрой ручей','Закрой брёвнами две протечки и спаси поляну от воды.',m=>{
  m.add('pool','water',0,9,6);
  for(let i=0;i<2;i++){
    m.add('wood'+i,'beam',i?9:-9,1,3);m.add('leak'+i,'water',i?3:-3,9,2);
    m.visit('wood'+i,'Подними бревно.');carry(m,'wood'+i);
    m.visit('leak'+i,'Перекрой протечку.','hide("leak'+i+'");lift("wood'+i+'",0);resize("pool",'+(i ? .25 : .65)+');');
  }
});
add('watering','Оранжерея',/оранжере|теплиц|кактус/iu,'farmer','спаси оранжерею','Возьми ведро. Раздели запас между тремя кактусами.',m=>{
  m.add('bucket','bucket_water',0,0,1.5);m.visit('bucket','Возьми ведро воды.');m.during('move("bucket",x+1,z);');
  for(let i=0;i<3;i++){
    m.add('plant'+i,'furniture_cactus_medium_a',i*8-8,i===1?16:6,1.6);
    m.visit('plant'+i,'Дай кактусу одну порцию воды.','resize("plant'+i+'",1.8);resize("bucket",'+(.8-i*.3).toFixed(1)+');');
  }
});

// Ingredients turn into the finished dish on the work surface.
function recipe(parts,result,verb,seconds){
  return m=>{
    m.add('plate','restaurant_cuttingboard',0,7,3);m.add('meal','restaurant_food_'+result,0,7,2,true);
    parts.forEach(([food,label],i)=>{
      m.add('part'+i,'restaurant_food_ingredient_'+food,[-8,9,-7][i],i*6,1.4);
      m.visit('part'+i,label,'move("part'+i+'",ox("plate"),oz("plate"));lift("part'+i+'",'+(.4+i*.5)+');');
    });
    m.visit('plate',verb,'ready=t;'+parts.map((_,i)=>'hide("part'+i+'");').join(''));
    hold(m,'plate','Дождись готовности у доски.',seconds,'show("meal");lift("meal",0.6);');
  };
}
add('burger','Собери бургер',/бургер/iu,'chef','собери бургер','Положи начинку между половинками булочки в верном порядке.',
  recipe([['bun_bottom','Выложи нижнюю булочку.'],['burger_cooked','Добавь котлету.'],['bun_top','Накрой второй половинкой.']],'burger','Собери слои вместе.',.5));
add('soup','Свари суп',/свари суп|сварить суп|овощной суп|варит суп/iu,'chef','свари суп','Собери овощи, нарежь их и дождись готовности супа.',
  recipe([['potato','Почисти картошку.'],['carrot','Нарежь морковь.'],['onion','Добавь лук.']],'stew','Поставь суп вариться.',2));
add('salad','Салат',/салат/iu,'chef','приготовь салат','Собери свежие овощи с двух грядок и приготовь обед.',
  recipe([['lettuce','Вымой салатные листья.'],['tomato_slice','Нарежь помидор.']],'dinner','Перемешай овощи.',.75));
add('picnic','Пикник',/пикник/iu,'explorer','устрой пикник','Разверни коврик и приведи друга на обед под деревом.',m=>{
  m.add('rug','furniture_rug_oval_a',7,12,4);m.start('resize("rug",0.3);');
  m.add('pal','buddy',-9,3,2);m.add('food','restaurant_food_dinner',7,12,1,true);
  m.visit('rug','Разложи коврик.','resize("rug",1);');m.visit('pal','Пригласи друга на пикник.');
  escort(m,'pal','rug','Вместе вернитесь к коврику.');m.visit('rug','Подай обед.','show("food");');
});
add('bakery','Пекарня',/пекарн|испеки хлеб|испечь хлеб/iu,'chef','испеки хлеб','Дай тесту подняться и отнеси его в печь.',m=>{
  m.add('dough','restaurant_food_ingredient_bun',-6,2,1);m.add('oven','restaurant_oven',8,12,3);
  m.visit('dough','Замеси тесто.','ready=t;');m.during('resize("dough",min(2,1+(t-ready)*0.5));',true);
  hold(m,'dough','Подожди у теста, пока оно поднимется.',2);carry(m,'dough');
  m.visit('oven','Положи тесто в печь.','hide("dough");ready=t;');
  hold(m,'oven','Подожди у печи до готовности.',1.4,'show("dough");lift("dough",0);');
});
add('market','Рынок',/рынок|на рынке|лавка овощ/iu,'farmer','открой рынок','Разложи овощи по заказам и получи оплату от покупателя.',m=>{
  m.add('buyer','buddy',0,17,2);m.add('cash','coin',0,17,1,true);
  for(const [i,food] of ['carrots','tomatoes','cheese'].entries()){
    m.add('box'+i,'restaurant_crate_'+food,i*8-8,i===1?10:1,2);
    m.visit('box'+i,'Взвесь '+['морковь','помидоры','сыр'][i]+'.','resize("box'+i+'",0.5);');
  }
  m.visit('buyer','Выдай заказ.','show("cash");lift("cash",2);');
});
add('juice','Лимонад',/лимонад|соковыжимал/iu,'chef','приготовь лимонад','Наполни бутылку водой, добавь сок и перемешай.',m=>{
  m.add('jar','dungeon_bottle_b_green',-7,1,1.6);m.add('well','bucket_water',7,7,2);m.add('fruit','ball',-7,14,1.3);
  m.visit('jar','Возьми бутылку.');m.during('move("jar",x+1,z);lift("jar",1);');
  m.visit('well','Налей воду.','resize("jar",1.3);');m.visit('fruit','Выжми сок.','hide("fruit");ready=t;');
  m.during('turn("jar",t*8);');hold(m,'well','Вернись к воде и взболтай лимонад.',1);
});
add('dishes','Помой посуду',/посуд|помой тарел/iu,'chef','вымой посуду','Вымой миски в воде и поставь их сушиться.',m=>{
  m.add('sink','water',0,8,3);m.add('rack','restaurant_dishrack',6,16,3);
  for(let i=0;i<2;i++){
    m.add('bowl'+i,'restaurant_bowl_dirty',i?8:-8,1,1.5);
    m.visit('bowl'+i,'Возьми грязную миску.');carry(m,'bowl'+i);
    m.visit('sink','Ополосни миску.','hide("bowl'+i+'");resize("rack",'+(1+i*.35)+');');
  }
  m.visit('rack','Расставь чистые миски.','show("clean");');m.add('clean','restaurant_dishrack_plates',6,16,2,true);
});

// Space flight, navigation and equipment.
add('orbit','Спутник на орбите',/спутник.{0,12}орбит|запуст.{0,12}спутник/iu,'astronaut','запусти спутник','Собери спутник и выведи его на круговую орбиту.',m=>{
  m.add('body','space_cargo_a',-6,0,2);m.add('hub','space_structure_low',0,9,3);m.add('cell','battery',9,0,1.5);
  m.visit('cell','Подними аккумулятор.');carry(m,'cell');m.visit('body','Соедини модули.','hide("cell");');
  m.visit('hub','Включи двигатели.','ready=t;');m.during('move("body",ox("hub")+7*sin(t),oz("hub")+7*cos(t));lift("body",4);');
  hold(m,'hub','Проверь орбиту со станции.',2);
});
add('rover','Луноход',/луноход|марсоход/iu,'astronaut','проведи луноход','Иди к трём точкам и дождись лунохода у каждой.',m=>{
  m.add('car','space_spacetruck',0,0,3);
  for(let i=0;i<3;i++){
    const id='rock'+i;
    m.add(id,'space_rock_a',i===1?-8:8,i*8,2);
    m.during('seek("car",ox("'+id+'"),oz("'+id+'"),4);',true);
    m.visit(id,'Дождись замера у камня '+(i+1)+'.','resize("'+id+'",0.5);',false,2,'near("'+id+'",2)&&touch("car","'+id+'",2)',3);
  }
});
add('launch','Старт ракеты',/старт ракет|запус[кт].{0,8}ракет|взл[её]т ракет/iu,'astronaut','запусти ракету','Заправь корабль и наблюдай за пуском из центра управления.',m=>{
  m.add('ship','space_lander_a',0,12,4);m.add('fuel','barrel',-9,0,2);m.add('desk','space_lights',8,3,3);
  m.visit('fuel','Подбери топливо.');carry(m,'fuel');m.visit('ship','Заправь корабль.','hide("fuel");');
  m.visit('desk','Дай команду на взлёт.','ready=t;');m.during('lift("ship",min(11,(t-ready)*(t-ready)));');
  hold(m,'desk','Веди ракету с пульта до выхода на орбиту.',3.4);
});
add('comet','Поймай комету',/комет/iu,'pilot','поймай комету','Поймай два пролетающих осколка и принеси в лабораторию.',m=>{
  m.add('lab','space_basemodule_a',0,17,5);
  for(let i=0;i<2;i++){
    m.add('tail'+i,'crystal',0,2+i*9,2);
    swing(m,'tail'+i,'lab',8,.22);
    m.visit('tail'+i,'Догони сверкающий осколок.','hide("tail'+i+'");');
  }
  m.visit('lab','Передай образцы учёным.','show("sample");');m.add('sample','star',0,14,2,true);
});
add('drill','Буровая станция',/буров|добы.{0,12}руду/iu,'builder','добудь руду','Настрой бур, дождись появления руды и погрузи её в кузов.',m=>{
  m.add('machine','space_drill_structure',-6,4,4);m.add('ore','crystal',-4,5,1.6,true);m.add('truck','space_spacetruck',9,14,4);
  m.visit('machine','Включи бур.','ready=t;');m.during('turn("machine",t*2);',true);
  hold(m,'machine','Побудь у бура, пока появится руда.',1.5,'show("ore");');
  m.visit('ore','Подними руду.');carry(m,'ore');m.visit('truck','Загрузи кузов.','hide("ore");');
});
add('docking','Стыковка',/стыковк|пристык/iu,'pilot','состыкуй модули','Проведи груз через два кольца к станции.',m=>{
  m.add('cargo','space_cargo_a',0,-2,2);
  for(let i=0;i<3;i++){
    const id='port'+i;
    m.add(id,i===2?'space_landingpad_small':'ring',[8,-7,4][i],2+i*7,3);
    m.visit(id,'Включи наведение на точку '+(i+1)+'.');
    m.during('seek("cargo",ox("'+id+'"),oz("'+id+'"),10);',true);
    m.visit(id,'Дождись стыковки.','',false,2,'touch("cargo","'+id+'",1)',2);
  }
});
add('eclipse','Затмение',/затмени/iu,'astronaut','сними затмение','Дождись, когда луна закроет светило, и прояви снимок.',m=>{
  m.add('sun','star',0,13,3);m.add('moon','rock',0,12,3);m.add('post','pad',0,2,3);m.add('lab','space_cargo_b_packed',8,16,2);
  m.start('lift("moon",4);lift("sun",4);');m.visit('post','Настрой телескоп.');
  swing(m,'moon','sun',7,1.4);
  m.visit('post','Останься у телескопа до затмения.','',false,2,'near("post",2)&&touch("moon","sun",1.6)',2.6);
  m.visit('lab','Прояви снимок у контейнера.');
});
add('gravity','Невесомость',/невесомост|антигравитац/iu,'astronaut','включи невесомость','Активируй лунные батуты и достань звёзды над ними.',m=>{
  for(let i=0;i<3;i++){
    const id='jump'+i;
    m.add(id,'pad',[-7,8,0][i],i*8,3);m.add('gem'+i,'star',[-7,8,0][i],i*8,1.5);
    m.start('lift("gem'+i+'",3);');
    m.visit(id,'Прыгни с площадки за звездой.','hide("gem'+i+'");',true,2,'near("'+id+'",2)&&y>2.6',1,'if(near("'+id+'",2)&&action){jump(12);}');
  }
});

add('pearl','Жемчужины',/жемчуж/iu,'diver','отыщи жемчуг','Собери жемчуг со дна. Между погружениями возвращайся к бую за воздухом.',m=>{
  m.add('buoy','ring',0,4,3);
  for(let i=0;i<2;i++){
    const id='pearl'+i;
    m.add(id,'shell',i?-9:9,14,2);
    m.visit('buoy','Набери воздуха на восемь секунд.','ready=t;');
    m.during('if(t-ready>8){teleport(ox("buoy"),oz("buoy"));ready=t;}',true);
    m.visit(id,'Быстрее к раковине, пока хватает воздуха!','hide("'+id+'");');
  }
});
add('tide','Прилив',/прилив|отлив/iu,'diver','пережди прилив','Дождись отлива на островках и доберись до берега.',m=>{
  for(let i=0;i<3;i++){
    const id='isle'+i;
    m.add(id,'rock',i===1?-6:6,i*8,3);m.add('wave'+i,'water',i===1?-6:6,i*8,5);
    m.during('lift("wave'+i+'",1+sin(t*2));',true);
    m.visit(id,'Стой на островке, пока вода не спадёт.','hide("wave'+i+'");',false,2,'near("'+id+'",2)&&sin(t*2)<-0.5',3);
  }
});
add('treasure','Пиратский клад',/пиратск.{0,8}клад|поиск клад|найди клад|найти клад|сокровищ/iu,'pirate','найди клад','Расспроси капитана, загляни под камень и отыщи сундук.',m=>{
  m.add('pirate','buddy',7,1,2);m.add('stone','rock',-9,8,3);m.add('key','key',-9,8,1.4,true);
  m.add('chest','dungeon_chest_gold',6,17,3,true);m.add('prize','coin',6,17,2,true);
  m.visit('pirate','Спроси капитана о тайнике.','turn("pirate",3);');
  m.visit('stone','Капитан: «Я оставил ключ под камнем!»','hide("stone");show("key");');
  m.visit('key','Возьми ключ. На нём карта!','hide("key");show("chest");');
  m.visit('chest','Открой сундук.','hide("chest");show("prize");lift("prize",2);');
});
add('fossil','Раскопки',/раскопк|археолог|окаменел/iu,'explorer','раскопай окаменелости','Проведи раскопки и сложи находки в музейную витрину.',m=>{
  m.add('case','pad',0,12,4);
  for(let i=0;i<3;i++){
    m.add('stone'+i,'rock',i*8-8,i===1?2:10,2.4);m.add('relic'+i,'shell',-2+i*2,12,1.6,true);
    hold(m,'stone'+i,'Остановись на месте раскопок.',1.2,'hide("stone'+i+'");show("relic'+i+'");');
  }
  m.visit('case','Подпиши находки для музея.');
});
add('glacier','Ледник',/ледник|льдин/iu,'explorer','перескочи льдины','Льдины медленно дрейфуют. Переберись с одной на другую.',m=>{
  m.add('bank','flag_red',0,18,3);
  for(let i=0;i<3;i++){
    m.add('ice'+i,'pad',0,i*6,3);swing(m,'ice'+i,'bank',6,.21+i*.05);
    m.visit('ice'+i,'Догони льдину и закрепи её.','jump(6);');
  }
  m.visit('bank','К флагу на берегу!','',false);
});
add('canyon','Каньон',/каньон/iu,'explorer','пройди каньон','Обойди скалы и уклонись от камнепада. Касание вернёт тебя к флагу.',m=>{
  m.add('flag','flag_blue',0,-2,2);m.add('rock','rock',0,8,2);
  m.visit('flag','Отметь путь флагом.');
  m.during('move("rock",ox("flag")+3*sin(t*'+m.speed+'),oz("rock"));if(near("rock",1.3)){teleport(ox("flag"),oz("flag"));}');
  circuit(m,[[-8,4],[-8,12],[7,17]],'ring','Обогни камень');
});
add('dive','Водолаз',/водолаз|затонувш.{0,10}груз/iu,'diver','подними груз','Привяжи к грузу два поплавка и подними его со дна.',m=>{
  m.add('cargo','crate_A_big',0,8,3);
  for(let i=0;i<2;i++){
    m.add('float'+i,'ball',i?9:-9,i*14,2);m.visit('float'+i,'Забери поплавок.');carry(m,'float'+i);
    m.visit('cargo','Закрепи поплавок на ящике.','move("float'+i+'",ox("cargo")+'+(i?2:-2)+',oz("cargo"));lift("cargo",'+(i+1)+');');
  }
});
add('geyser','Долина гейзеров',/гейзер/iu,'explorer','изучи гейзеры','Подойди к источнику и дождись, пока струя поднимет тебя.',m=>{
  for(let i=0;i<3;i++){
    const id='spring'+i;
    m.add(id,'water',i===1?9:-6,i*8,3);
    m.visit(id,'Поймай струю гейзера.','',false,2,'near("'+id+'",2)&&y>1.3',3.6,
      'lift("'+id+'",1+sin(t*2));if(near("'+id+'",2)&&sin(t*2)>0.6){jump(10);}');
  }
});

// Puzzles and the three-stage guardian.
add('cipher','Цветовой код',/цветов.{0,5}код|шифр/iu,'explorer','расшифруй код','Код замка — синий, красный, синий. Введи его у флагов.',m=>{
  m.add('blue','flag_blue',-8,6,3);m.add('red','flag_red',8,6,3);m.add('lock','dungeon_chest',0,16,2);
  for(const id of ['blue','red','blue'])m.visit(id,'Коснись '+(id==='blue'?'синего':'красного')+' флага.','turn("'+id+'",t);');
  m.visit('lock','Код верный! Открой сундук.','hide("lock");show("star");');m.add('star','star',0,16,2,true);
});
add('mirrors','Зеркала',/зеркал/iu,'wizard','настрой зеркала','Твоя копия повторяет движения зеркально. Проведи её к звёздам.',m=>{
  m.add('center','pad',0,9,2);m.add('copy','buddy',0,0,2);
  m.during('move("copy",2*ox("center")-x,z);');
  for(let i=0;i<3;i++){
    const x=i===1?8:-6;
    m.add('pad'+i,'ring',x,i*7,2);m.add('gem'+i,'star',-x,i*7,2);
    m.visit('pad'+i,'Встань в кольцо, чтобы двойник коснулся звезды.','hide("gem'+i+'");',false,2,'touch("copy","gem'+i+'",1.6)');
  }
});
add('echo','Повтори узор',/повтори узор|узор из|эхо/iu,'artist','повтори узор','Пройди по плитам в форме звезды и вернись к началу.',m=>{
  circuit(m,[[0,18],[-7,0],[10,12],[-10,12],[7,0],[0,17]],'pad','Повтори звёздный узор');
});
add('clock','Часовая башня',/часов.{0,5}башн|заведи часы/iu,'builder','заведи часы','Верни маятник в часы, заведи механизм и поймай полдень.',m=>{
  m.add('dial','ring',0,12,5);m.add('hand','beam',0,12,3);m.add('weight','rock',7,0,1.4);
  m.visit('weight','Возьми гирю.');carry(m,'weight');m.visit('dial','Заведи часы.','hide("weight");');
  m.during('turn("hand",t*2);');
  m.visit('dial','Стой у часов до полудня.','turn("hand",0);',false,2,'near("dial",2)&&cos(t*2)>0.94',3.4);
});
add('scales','Весы',/весы|уравновес/iu,'builder','уравновесь весы','На одной чаше большой камень. На вторую положи два маленьких.',m=>{
  m.add('left','pad',-4,9,4);m.add('right','pad',4,9,4);m.add('weight','rock',-4,9,2);m.start('lift("right",2);');
  for(let i=0;i<2;i++){
    m.add('w'+i,'rock',i?-8:8,i*15,1);m.visit('w'+i,'Подними маленький камень.');carry(m,'w'+i);
    m.visit('right','Положи камень на чашу.','lift("right",'+(1.5-i*.5)+');lift("left",'+(.5+i*.5)+');lift("weight",'+(1+i*.5)+');lift("w'+i+'",1.5);');
  }
});
add('portal','Портальная сеть',/портальн.{0,6}сет|телепорт/iu,'wizard','свяжи порталы','Собери сеть из трёх переходов и активируй её у кристалла.',m=>{
  for(let i=0;i<3;i++)m.add('gate'+i,'ring',[-8,9,-7][i],i*8,3);
  m.add('core','crystal',9,16,2);
  for(let i=0;i<3;i++)m.visit('gate'+i,'Пройди через портал '+(i+1)+'.','teleport(ox("gate'+((i+1)%3)+'"),oz("gate'+((i+1)%3)+'"));hide("gate'+i+'");');
  m.visit('core','Закрепи сеть кристаллом.','show("gate0");show("gate1");show("gate2");');
});
add('freeze','Заморозь время',/замороз.{0,8}врем|останов.{0,8}врем/iu,'wizard','останови время','Заморозь вращение и успей взять кристалл, пока часы стоят.',m=>{
  m.add('switch','pad',0,2,3);m.add('gem','crystal',0,10,2);m.add('box','dungeon_chest',0,18,3);
  swing(m,'gem','switch',6,1);
  m.visit('switch','Заморозь кристалл на пять секунд.','ready=t;');
  m.during('if(t-ready>5){move("gem",ox("switch")+6*sin(t),oz("gem"));}if(near("switch",2)&&action){ready=t;}',true);
  m.visit('gem','Забери кристалл. Не успел? Снова включи плиту.','hide("gem");',true,2,'near("gem",2)&&action&&t-ready<=5');
  m.visit('box','Спрячь кристалл в сундук.');
});
add('giant','Босс великан',/великан|(?<!(?:ледян|грозов)[а-яё]{1,4}\s)босс(?:а|ом)?(?![а-яё]|.{0,15}(?:ледян|гроз|льда))/iu,'wizard','успокой великана','Страж вырос из-за чар. Сними три печати и верни ему прежний рост.',m=>boss(m,'giant'));
add('frost','Ледяной страж',/ледян.{0,6}(?:страж|босс)|босс.{0,7}(?:льда|ледян)/iu,'wizard','растопи ледяные чары','Верни стражу тепло. Удержи огонёк и догони льдину.',m=>boss(m,'frost'));
add('storm','Повелитель грозы',/повелител.{0,6}гроз|грозов.{0,6}босс|босс.{0,6}гроз/iu,'wizard','утихомирь грозу','Дождись затишья, поймай искру и отведи грозу от деревни.',m=>boss(m,'storm'));

export function boss(m,id,dormant=false){
  const custom=!dormant&&m.bossSpec?.kind===id?m.bossSpec:null;
  m.add(id,'robot',0,11,5.6,dormant);m.add('base','pad',0,-2,3,dormant);
  m.visit('base','Встань на щит и разбуди стража.','ready=t;show("seal0");');
  for(let i=0;i<3;i++)m.add('seal'+i,'crystal',[-9,9,0][i],[4,7,17][i],2,dormant||i>0);
  const crack=i=>'hide("seal'+i+'");resize("'+id+'",'+[.78,.56,.35][i]+');'+(i<2?'show("seal'+(i+1)+'");':'');
  m.during('turn("'+id+'",t);',true);
  const first=custom?.first??({frost:'hold',storm:'pulse'})[id];
  if(first==='hold')hold(m,'seal0','1/3 · Согревай огонёк две секунды.',2,crack(0));
  else if(first==='pulse')gate(m,'seal0','1/3 · Стой рядом, пока искра не поднимется.',crack(0));
  else m.visit('seal0','1/3 · Сними первую печать.',crack(0));
  m.during('patrol("'+id+'",ox("base")-5,oz("base")+12,ox("base")+5,oz("base")+12,'+(m.speed+2)+');',true);
  const second=custom?.second??({giant:'still',storm:'circle'})[id];
  if(second==='still')hold(m,'seal1','2/3 · Удерживай кристалл две секунды.',2,crack(1));
  else{
    m.during('move("seal1",ox("base")+8+3*sin(t*0.55),oz("base")+9+'+(second==='circle'?'3*cos(t*0.55)':'0')+');',true);
    m.visit('seal1',second==='circle'?'2/3 · Поймай летящую искру.':'2/3 · Догони плывущую льдину.',crack(1));
  }
  // Contact sends the player to the shield, keeping both cleared phases.
  const speed=(m.speed*.65).toFixed(2);
  const chase=custom?.third==='watch'?'guard("'+id+'",ox("base"),oz("base")+13,10,'+speed+');':
    'seek("'+id+'",x,z,'+speed+(custom?.third==='dash'?'*(1+sin(t*3))':'')+');';
  m.during(chase+'if(near("'+id+'",1.3)){teleport(ox("base"),oz("base"));move("'+id+'",ox("base")-10,oz("base")+9);}',true);
  m.visit('seal2','3/3 · Обойди стража и сними последнюю печать!',crack(2));
  m.visit(id,'Чары сняты! Подойди и подружись со стражем.','jump(7);');
}

add('rail','Железная дорога',/железн.{0,6}дорог|машинист/iu,'builder','открой железную дорогу','Соедини пути и проводи вагон до станции.',m=>{
  m.add('cart','space_spacetruck_trailer',0,-2,3);
  for(let i=0;i<3;i++){
    m.add('rail'+i,'beam',0,3+i*5,4,true);m.add('pile'+i,'resource_stone',i===1?8:-8,i*7,2);
    m.visit('pile'+i,'Уложи рельсы на место.','show("rail'+i+'");hide("pile'+i+'");');
    m.during('seek("cart",ox("rail'+i+'"),oz("rail'+i+'"),4);',true);
  }
  m.visit('rail2','Встреть вагон на станции.','',false,2,'near("rail2",2)&&touch("cart","rail2",2)',3);
});
add('crane','Подъёмный кран',/подъ[её]мн.{0,5}кран|крановщик/iu,'builder','управляй краном','Подними груз над преградой, перемести и опусти на платформу.',m=>{
  m.add('load','crate_A_big',-6,9,2);m.add('wall','beam',0,9,3);m.add('dest','pad',6,9,3);
  m.visit('load','Зацепи груз.','lift("load",4);');m.add('lever','traffic',0,0,2);
  m.visit('lever','Переведи стрелу крана.');
  m.during('seek("load",ox("dest"),oz("dest"),6);');
  m.visit('dest','Опусти ящик на площадку.','lift("load",0.3);',true,2,'near("dest",2)&&touch("load","dest",1)&&action');
});
add('recycle','Сортировка отходов',/сортир.{0,8}(?:отход|мусор)|переработк/iu,'courier','раздели отходы','Отнеси стекло к зелёному флагу, а бумагу к синему.',m=>{
  for(let i=0;i<2;i++){
    m.add('bin'+i,i?'flag_blue':'dungeon_banner_green',i?8:-8,14,3);
    m.add('waste'+i,i?'furniture_book_single':'dungeon_bottle_a_green',i?-7:7,0,1.5);
    m.visit('waste'+i,i?'Подними старую тетрадь.':'Забери бутылку.');carry(m,'waste'+i);
    m.visit('bin'+i,i?'Бумагу к синему флагу.':'Стекло к зелёному флагу.','hide("waste'+i+'");');
  }
});
add('library','Библиотека',/библиотек/iu,'explorer','помоги читателю','Узнай, какую книгу ищет читатель, и найди её на полке.',m=>{
  m.add('reader','buddy',0,0,2);m.add('book','furniture_book_single',8,12,1.5,true);
  m.add('shelf','furniture_shelf_a_big',-8,8,3);m.add('next','furniture_shelf_b_small',8,12,3);
  m.visit('reader','Спроси о книге.','turn("reader",3);');
  m.visit('shelf','Читатель: «Поищи сказки на большой полке».');
  m.visit('next','Здесь записка! Проверь маленькую полку.','show("book");lift("book",1.3);');
  m.visit('book','Возьми сказки.');carry(m,'book');m.visit('reader','Передай книгу читателю.','hide("book");');
});
add('theater','Кукольный театр',/театр|спектакл/iu,'artist','покажи спектакль','Подними занавес, выведи актёров на сцену и устрой танец.',m=>{
  m.add('curtain','dungeon_banner_blue',0,8,4);m.add('scene','pad',0,11,5);m.add('left','buddy',-9,11,2);m.add('right','robot',9,11,2);
  m.visit('curtain','Подними занавес.','lift("curtain",5);');
  for(const [i,id] of ['left','right'].entries()){
    m.visit(id,'Позови артиста на сцену.');m.during('seek("'+id+'",ox("scene")+'+(i?2:-2)+',oz("scene"),5);');
  }
  m.during('lift("left",1+sin(t*5));lift("right",1+cos(t*5));');
  hold(m,'scene','Встань на сцену и начни танец.',2,'jump(8);');
});
add('blackout','Верни свет в город',/верни свет|отключили свет|блэкаут/iu,'builder','освети квартал','Заряди подстанцию и проложи линию от неё к домам.',m=>{
  m.add('power','battery',0,0,2);m.visit('power','Подключи главный аккумулятор.','hide("power");');
  for(let i=0;i<3;i++){
    m.add('post'+i,'city_streetlight',i===1?7:-7,i*7,4);m.add('light'+i,'star',i===1?7:-7,i*7,1,true);
    m.visit('post'+i,'Подключи уличный фонарь.','show("light'+i+'");lift("light'+i+'",3.5);');
  }
});
