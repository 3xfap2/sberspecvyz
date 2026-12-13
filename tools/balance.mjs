import { buildMissions, stageTasks, savedMissions } from '../public/missions.mjs';
import { verifyProgram } from '../public/game-program.mjs';

const ideas = ['Футбол','Курьер','Пиццерия','Построй мост','Пройди лабиринт','Вырасти тыкву','Питомник','Кафе','Почини маяк','Парковка','Погоня','Построй город','Мелодия','Спаси яйца от лавы','Отведи друзей к ракете','Аквариум','Обменяй ракушки','Зажги фонари','Почини солнечные панели','Светофоры','Детектив','Ветеринар'];
const profiles = [0,5,12];
for (const difficulty of ['easy','normal','hard']) {
  const unique = new Set();
  const wins = profiles.map(()=>0);
  for (const prompt of ideas) {
    const spec = buildMissions(prompt,null,difficulty);
    unique.add(savedMissions(spec)[0]);
    profiles.forEach((delay,i)=>{
      try {
        verifyProgram(spec.program,undefined,delay);
        wins[i]++;
      } catch (error) {
        console.error(difficulty,prompt,delay*50+' ms',error.message);
        process.exitCode=1;
      }
    });
  }
  if(unique.size!==Object.keys(stageTasks).length)throw Error('Проверь список игр');
  console.log(difficulty, profiles.map((delay,i)=>delay*50+' ms — '+wins[i]+'/'+ideas.length).join(', '));
}
