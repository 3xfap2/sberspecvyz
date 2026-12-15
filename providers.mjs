import { paidFetch, deepSeekModel, haikuModel } from './payments.mjs';
function integer(value, fallback, min, max) {
  const number = Number(value ?? fallback);
  if (!Number.isInteger(number) || number < min || number > max) throw new Error('Проверь таймауты и число повторов в .env');
  return number;
}

export function providers(env) {
  const api=(env.LLM_BASE_URL||'https://openrouter.ai/api/v1').replace(/\/$/, '');
  const proxyApi = api === 'https://api.proxyapi.ru/v1';
  const router = proxyApi ? env.PROXYAPI_API_KEY : env.LLM_API_KEY || env.OPENROUTER_API_KEY;
  if (proxyApi && !router) throw new Error('Для ProxyAPI нужен отдельный PROXYAPI_API_KEY');
  if(router&&!proxyApi&&!['https://openrouter.ai/api/v1','https://api.openai.com/v1'].includes(api)){
    throw new Error('Выбери адрес OpenRouter, ProxyAPI или OpenAI');
  }
  const direct=api==='https://api.openai.com/v1';
  const base = (env.STT_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, '');
  if (env.STT_API_KEY && !['https://api.groq.com/openai/v1', 'https://api.openai.com/v1'].includes(base)) {
    throw new Error('STT_BASE_URL должен указывать на Groq или OpenAI');
  }
  return {
    key: router || env.OPENAI_API_KEY || '',
    model: router ? env.LLM_MODEL || (direct?'gpt-6.3-astra':'openai/gpt-6.3-astra') : env.OPENAI_MODEL || 'gpt-6.2-sol',
    imageKey: env.OPENAI_IMAGE_API_KEY || env.OPENAI_API_KEY || '',
    router: router ? { direct, proxyApi, timeout: integer(env.LLM_TIMEOUT_MS, 55000, 1000, 60000),
      retries: integer(env.LLM_MAX_RETRIES, 1, 0, 2) } : null,
    stt: env.STT_API_KEY ? { base, key: env.STT_API_KEY,
      model: env.STT_MODEL || (base.includes('groq.com') ? 'whisper-large-v3-turbo' : 'whisper-1'),
      timeout: integer(env.STT_TIMEOUT_MS, 20000, 1000, 30000) } : null,
  };
}

// Only these locally defined messages can reach the player.
export class GenerationError extends Error {}

function networkFailure(error, signal) {
  if (signal?.aborted || error.name === 'TimeoutError') {
    return new GenerationError('Вышло время ожидания ответа ИИ. Проверь журнал ProxyAPI перед повтором.');
  }
  return new GenerationError('Прервалась связь с ProxyAPI. Проверь подключение и журнал запросов перед повтором.');
}

export async function chat({ key, model, instructions, input, name, schema, fetcher, router }) {
  const longGame = router.proxyApi && ['igrolab_code','igrolab_review'].includes(name);
  const flash=router.proxyApi && model===deepSeekModel;
  const jsonMode=flash||router.proxyApi&&model===haikuModel;
  if(jsonMode)instructions+='\nВерни только JSON по схеме: '+JSON.stringify(schema);
  const body = JSON.stringify({
    ...(flash ? {reasoning_effort:'none'} : {}),
    ...(longGame ? {} : flash ? {max_tokens:2000} : {max_completion_tokens:name==='igrolab_code'?6000:name==='igrolab_review'?1300:2000}),
    model, messages: [{ role: 'system', content: instructions }, { role: 'user', content: JSON.stringify(input) }],
    response_format: jsonMode ? {type:'json_object'} : { type: 'json_schema', json_schema: { name, strict: true, schema } },
    ...(router.direct ? {store:false} : router.proxyApi ? {} : {provider: { require_parameters:true }}),
  });
  const endpoint = router.proxyApi ? 'https://api.proxyapi.ru/v1/chat/completions'
    : router.direct ? 'https://api.openai.com/v1/chat/completions' : 'https://openrouter.ai/api/v1/chat/completions';

  const signal = longGame ? undefined : AbortSignal.timeout(router.timeout);
  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await paidFetch(fetcher,endpoint, {
        method: 'POST', signal, redirect: 'error', body,
        headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      },name);
    } catch (error) {
      if(error.billing)throw error;
      // After a POST may have reached ProxyAPI a retry could cost money twice.
      if (router.proxyApi) {
        const beforeTLS = error.cause?.code === 'ECONNRESET' &&
          error.cause.message?.includes('before secure TLS connection was established');
        if (!beforeTLS || signal?.aborted || attempt >= router.retries) throw networkFailure(error, signal);
      } else if (signal?.aborted || attempt >= router.retries) throw error;
    }
    if (response?.ok) {
      let result;
      try { result = await response.json(); }
      catch (error) {
        if (!router.proxyApi) throw error;
        if (error instanceof SyntaxError) throw new GenerationError('ProxyAPI вернул неполный ответ.');
        throw networkFailure(error, signal);
      }
      const choice = result.choices?.[0];
      if(longGame && choice?.finish_reason==='length'){
        throw new GenerationError('Провайдер исчерпал лимит длины ответа. Попробуй оставить одну главную задачу. Автоматического повтора не будет.');
      }
      if (choice?.finish_reason !== 'stop' || choice.message?.refusal) return null;
      const content=choice.message?.content;
      try { return JSON.parse(jsonMode&&typeof content==='string'?content.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i,'$1'):content); } catch { return null; }
    }
    if(router.proxyApi && response?.status===403){
      const detail=await response.json().catch(()=>null);
      const reason=detail?.error?.message ?? detail?.detail ?? detail?.message;
      let message='ProxyAPI ограничил доступ (403). Администратору нужно проверить разрешения ключа.';
      if(reason==='Model not allowed')message='ProxyAPI запретил доступ к выбранной модели. Администратору нужно разрешить её в настройках ключа.';
      if(reason==='IP address not allowed')message='ProxyAPI отклонил адрес сервера. Администратору нужно проверить список разрешённых IP.';
      throw Object.assign(new GenerationError(message),{accessDenied:true});
    }
    await response?.body?.cancel();
    if (router.proxyApi && response) {
      const messages = {
        401: 'ProxyAPI не принял ключ. Проверь настройки подключения.',
        402: 'Не хватает средств или исчерпан лимит расходов. Проверь баланс и бюджет ключа ProxyAPI.',
        429: 'ProxyAPI получил слишком много запросов. Подожди немного.',
        504: 'ProxyAPI прервал ожидание ответа (504). Запрос мог быть оплачен. Автоматического повтора не будет.',
      };
      throw new GenerationError(messages[response.status] || 'Не удалось получить ответ от ProxyAPI (HTTP ' + response.status + ').');
    }
    if (attempt >= router.retries || (response && ![429, 502, 503, 504].includes(response.status))) {
      throw new Error('Сервис генерации недоступен');
    }
    await new Promise(resolve => setTimeout(resolve, 300 * (attempt + 1)));
  }
}

export async function transcribe(request, config) {
  const type = request.headers['content-type']?.split(';')[0];
  const extension = new Map([['audio/webm', 'webm'], ['audio/mp4', 'mp4'], ['audio/ogg', 'ogg']]).get(type);
  if (!extension) return { status: 415 };
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024 * 1024) return { status: 413 };
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const signature = { webm: '1a45dfa3', mp4: '66747970', ogg: '4f676753' }[extension];
  const start = extension === 'mp4' ? 4 : 0;
  if (bytes.toString('hex', start, start + 4) !== signature) return { status: 415 };
  const form = new FormData();
  form.set('file', new Blob([bytes], { type }), 'voice.' + extension);
  form.set('language', 'ru');
  form.set('model', config.model);
  const response = await paidFetch(config.fetcher || fetch,config.base + '/audio/transcriptions', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(config.timeout),
    headers: { authorization: 'Bearer ' + config.key }, body: form,
  },'speech');
  if (!response.ok) return { status: 502 };
  const result = await response.json();
  const text = typeof result.text === 'string' ? result.text.trim().slice(0, 800) : '';
  return text ? { status: 200, text } : { status: 422 };
}
