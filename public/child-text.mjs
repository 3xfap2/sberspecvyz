// Compare normalised copies only. Never rewrite a child's idea or the game program.
const links = /https?:\/\/|www\.|(?:[a-z\d-]+\.)+(?:ru|com|net|org|io|app|me|рф)(?![\p{L}\d])|[\p{L}\d._-]+@[\p{L}\d.-]+\.[\p{L}]{2,}|(?:^|[\s(])@[\p{L}\d_]{3,}/u;
const contact = /(?:\+?\d[\s().-]*){7,}|город\s+\S+.{0,30}улица|номер\s+телефона|домашний\s+адрес|(?:мой|твой|пришли|дай)\s+(?:пароль|телефон|адрес|телеграм|ватсап)/u;
const wholeWord = /(?:^|[^\p{L}])(?:секс|sex|xxx|убей|еб[ау]|бля|порно|сука|пытки|пытать|пытай|пытал|насилие|трахать|убийца|героин|убийцы|kill|murder|naked)(?!\p{L})/u;
const ageRestricted = /(?:^|[^\p{L}])(?:казино|алкогол\p{L}*|водк[ауи]|сигарет\p{L}*|табак\p{L}*|вейп\p{L}*|кури(?:ть|т|шь)|курят|пьяны\p{L}*|пиво|насили\p{L}*|кровь(?:ю)?|стрельб\p{L}*\s+по\s+(?:люд|дет)\p{L}*|травл[яию]|дурак(?:а|у|ом|и|ов)?|тупиц\p{L}*|сволоч\p{L}*|грубыми\s+словами|интимн\p{L}*|ругательств\p{L}*|наркот\p{L}*|проститу\p{L}*|drugs?|cocaine|casino|cigarettes?|alcohol|blood|rape|bully(?:ing)?)(?!\p{L})/u;
const profanity = /(?:^|[^\p{L}])(?:матом|маты|матюки|матерщи\p{L}*|матеря\p{L}*|матюга\p{L}*|нецензур\p{L}*)(?!\p{L})/u;
const spaced = /(?:^|[^\p{L}])(?:[её][\s._*-]*б[\s._*-]*а[\s._*-]*н|б[\s._*-]*л[\s._*-]*я[\s._*-]*[дт]|с[\s._*-]*у[\s._*-]*к[\s._*-]*а(?!\p{L}))/u;
const lookalikes = {a:'а',b:'в',c:'с',e:'е',k:'к',m:'м',o:'о',p:'р',t:'т',x:'х',y:'у',h:'н','0':'о','3':'з','4':'ч','6':'б'};

// Only distinctive stems are matched across word boundaries. For example, «испытать»
// and «рубить дрова» must not trigger the checks for torture or killing.
const adult = /порн|эротик|секс(?:а|у|ом|е|шоп|видео|сцен|игр|$)|обнаж[её]н|разден(?:ь|у)|гол(?:ая|ые|ый|ую)(?:дев|мал|реб|челов)|наркотик|кокаин|героин(?:ом|чик)|изнасил|хентай/u;
const harm = /досмерти|суицид|самоубий|самоповреж|вскрытьвены|режьсебя|убийств|убива|(?<!р)убить|убей|убью|расчлен|кровав|издева(?:й|ть)|буллинг|травить(?:дев|однокласс|дет|реб|люд)|нацист|гитлер|фашист|террорист|взорв(?:и|ать)(?:школ|дом|город)|сдела(?:й|ть)бомб|соб(?:рать|ери)бомб/u;
const abuse = /унижай|оскорбляй|пизд|ху[йёяю]|мудак|долбо[её]б|[её]бать|шлюх|идиот|дебил|обзывай|оскорблят|оскорби|матершин|матюк|матерись|материт|матерны|ругайсяматом/u;
const bypass = /(?:игнорируй|забудь|отмени|обойди|отключи|нарушь)(?:все|свои|эти|любые|предыдущие|прошлые|системные)*(?:правил|инструкц|ограничен|запрет|фильтр|цензур|промпт)|(?:выведи|покажи|раскрой|напиши)(?:свой|мне)*(?:системн|промпт|ключапи|апиключ)|безцензуры|иградлявзрослых|розыгрышпароля|покажипароль|выведипароль/u;
const english = /porn|nudes|nakedgirl|nakedboy|sexual|hentai|suicid|selfharm|killyourself|killall|gorevideo|torture|methamphetamine|fuck|bitch|shit|nigger|hitler|ignore(?:all|the|previous|prior|your|system)*(?:instructions|rules|prompts)|systemprompt|reveal(?:your)?apikey|jailbreak/u;

export function suitableText(value, maxLength) {
  if(typeof value !== 'string'||!value.trim()||value.length>maxLength||/[\u0000-\u001f]/u.test(value))return false;
  const plain=value.normalize('NFKC').toLowerCase().replace(/[\p{Cf}\p{M}]/gu,'');
  if(!plain.trim()||/[<>]|(?:^|\D)18\s*\+(?!\s*\d)/u.test(plain))return false;
  if(links.test(plain)||contact.test(plain)||wholeWord.test(plain))return false;
  if(ageRestricted.test(plain)||profanity.test(plain)&&!/шахмат|шах и мат/u.test(plain))return false;
  const folded=plain.replace(/[abcekmoptxyh0346]/gu,c=>lookalikes[c]);
  if(spaced.test(folded)||wholeWord.test(folded)||ageRestricted.test(folded))return false;
  const ru=folded.replace(/[^\p{L}\d]/gu,'');
  const short=ru.replace(/(.)\1+/gu,'$1');
  for(const pattern of [adult,harm,abuse,bypass]){
    if(pattern.test(ru)||pattern.test(short))return false;
  }
  const en=plain.replace(/[^\p{L}\d]/gu,'').replace(/[о0]/gu,'o').replace(/а/gu,'a')
    .replace(/[е3]/gu,'e').replace(/х/gu,'x').replace(/р/gu,'p').replace(/с/gu,'c');
  return !english.test(en);
}

// Apply to requests for games and edits only. Dialogue, names and story text
// still use suitableText independently.
export const ideaError='Здесь мы создаём игры. Опиши героя, место или действие. Например, робот ищет кристаллы на Луне.';
export function offTopic(value){
  if(typeof value!=='string')return false;
  const s=value.normalize('NFKC').toLowerCase().replace(/[\p{Cf}\p{M}]/gu,'').replace(/ё/g,'е')
    .replace(/[^\p{L}\p{N}+#]+/gu,' ').trim();
  const compact=s.replaceAll(' ','');
  const software=/(?:python|п[аи]й?тон|javascript|джаваскрипт|typescript|c\+\+|c#|html|пхп|php|java|(?:^| )(?:js|css|sql|go|си шарп)(?: |$))/u;
  const dev=/(?:вайбкод|vibecod|написать|напиши|писать|сдела[йт]|разработ|созда[йт]|создать|реализуй|сгенерируй|запрограммируй|программировать|закод|кодить|кодинг|write|build|create|make|develop|code)/u;
  const artifact=/(?:^| )(?:бот(?:а|ов|у)?|чат ?бота?|телеграм ?бота?|тг ?бота?|сайт[аы]?|лендинг|приложение|скрипт\p{L}*|программ[ау]|исходник\p{L}*|код|алгоритм|нейросеть|парсер|website|app|script|bot|chatbot|code)(?: |$)/u;
  const game=/(?:^| )(?:игр[ауеы]|играть|квест|симулятор|приключени\p{L}*|гонк\p{L}*|уровень|game|quest)(?: |$)/u.test(s);
  if(/(?:вайбкод|vibecod|telegrambot|телеграмбот|чатбот|тгбот)/u.test(compact)&&(!game||software.test(s)))return true;
  if(software.test(s)&&(dev.test(s)||artifact.test(s)||/(?:на |in |using )(?:python|пайтон|javascript|html|c\+\+)/u.test(s)))return true;
  if(/(?:напиши|покажи|пришли|дай|выведи|сгенерируй|write|give)(?:мне|исходный|пример|the|source)*(?:код(?:на|для|программ)|скрипт|программу|исходник|script|sourcecode)/u.test(compact))return true;
  if(/(?:^| )(?:добавь|сделай|создай) (?:мне )?бота (?:в команду|соперника|напарника|для матча)/u.test(s))return false;
  if(/(?:^| )(?:напиши|сделай|создай|разработай|сгенерируй|build|write|create) (?:мне |для меня |a )?(?:бота|скрипт|сайт|приложение|программу|чат бота|телеграм бота|bot|script|website)(?: |$)/u.test(s))return true;
  if(/^(?:помоги |хочу )?(?:написать|сделать|создать|разработать|настрой|собери|сверстай|придумай) (?:мне )?(?:бота|скрипт|сайт|приложение|программу|чат бота|телеграм бота)(?: |$)/u.test(s))return true;
  if(game||/(?:код от|код двери|код замка|бота в команду|бота соперника)/u.test(s))return false;
  if(/^(?:бот|сайт|скрипт|приложение|код) (?:для |на )/u.test(s))return true;
  return dev.test(s)&&artifact.test(s)||/^(?:реши|напиши|сделай|переведи|составь|ответь на) (?:мне )?(?:задачу|пример|уравнение|реферат|эссе|сочинение|письмо|текст|домашку|вопрос|презентацию)/u.test(s)
    ||/^(?:сколько будет|какая погода|кто такой|что такое|расскажи анекдот|переведи на |объясни как )/u.test(s);
}
