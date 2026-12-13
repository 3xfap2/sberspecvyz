'use strict';

function speechRecorder(local) {
  const controller = new AbortController();
  const chunks = [];
  let recorder, stream, worker;
  function fail(error){
    worker?.terminate();
    if(controller.signal.aborted)return;
    controller.abort();
    if(recorder?.state==='recording')recorder.stop();
    release();
    api.onerror({error});
  }
  async function recognize(blob){
    const context=new OfflineAudioContext(1,1,16000);
    const audio=await context.decodeAudioData(await blob.arrayBuffer());
    if(controller.signal.aborted)return;
    const samples=audio.getChannelData(0);
    worker.postMessage(samples,[samples.buffer]);
  }
  function release() { stream?.getTracks().forEach(track => track.stop()); }
  const api = {
    async start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (controller.signal.aborted) return release();
        const mimeType = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(type => MediaRecorder.isTypeSupported(type));
        if (!mimeType) throw new Error();
        if(local){
          worker=new Worker('./assets/speech-worker.js');
          worker.onerror=()=>fail('local-model');
          worker.onmessage=({data})=>{
            if(controller.signal.aborted)return;
            worker.terminate();
            if(data.error||!data.text)return fail(data.error||'no-speech');
            this.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:data.text}}]});
            this.onend();
          };
        }
        recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 48000 });
        recorder.ondataavailable = event => chunks.push(event.data);
        recorder.onerror = () => fail('audio-capture');
        recorder.onstop = async () => {
          release();
          if (controller.signal.aborted) return;
          try {
            if(local)return await recognize(new Blob(chunks,{type:mimeType}));
            const response = await fetch('/api/v1/speech', {
              method: 'POST', signal: controller.signal, body: new Blob(chunks, { type: mimeType }),
            });
            if (!response.ok) return this.onerror({ error: response.status === 422 ? 'no-speech' : 'network' });
            const { text } = await response.json();
            this.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: text } }] });
            this.onend();
          } catch { fail(local?'no-speech':'network'); }
        };
        recorder.start();
        this.onstart();
      } catch (error) {
        release();
        fail(error.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture');
      }
    },
    stop() {
      if (!recorder) { this.abort(); this.onend(); return; }
      recorder.stop();
      release();
    },
    abort() {
      controller.abort();
      worker?.terminate();
      if (recorder?.state === 'recording') recorder.stop();
      release();
    },
  };
  return api;
}

function setupVoiceInput(root = document) {
  const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  const messages = {
    'not-allowed': 'Браузер не разрешил доступ к микрофону. Разреши его в настройках сайта или напиши идею.',
    'service-not-allowed': 'Распознавание голоса здесь недоступно. Идею можно написать.',
    'audio-capture': 'Браузер не нашёл микрофон. Подключи его или напиши идею.',
    'no-speech': 'Не расслышал фразу. Попробуй ещё раз или напиши её.',
    'local-model': 'Не удалось загрузить распознавание. Проверь связь и повтори запись.',
    'network': 'Сервис распознавания недоступен. Попробуй ещё раз или напиши идею.',
    'language-not-supported': 'Браузер сейчас не распознаёт русский язык. Идею можно написать.',
  };
  let active;
  let whisper = false;
  if (location.protocol !== 'file:') {
    fetch('/api/v1/speech').then(response => response.json())
      .then(config => { whisper = config.enabled === true; })
      .catch(() => { whisper = false; });
  }

  function finish(session, message) {
    if (active !== session) return false;
    active = undefined;
    clearTimeout(session.timer);
    session.button.disabled = false;
    session.button.textContent = 'Ввод голосом';
    session.button.setAttribute('aria-pressed', 'false');
    session.status.textContent = message;
    return true;
  }

  function cancel() {
    const session = active;
    if (session && finish(session, '')) session.recognition.abort();
  }

  function stop(session) {
    if (active !== session || session.button.disabled) return;
    clearTimeout(session.timer);
    session.button.disabled = true;
    session.status.textContent = session.local ? 'Распознаю на устройстве… В первый раз нужно загрузить модель (46 МБ).' : 'Распознаю фразу…';
    session.timer = setTimeout(() => {
      if (finish(session, 'Распознавание заняло слишком много времени. Попробуй ещё раз.')) session.recognition.abort();
    }, session.local ? 90000 : session.cloud ? 33000 : 5000);
    try {
      session.recognition.stop();
    } catch {
      if (finish(session, 'Ввод остановлен.')) session.recognition.abort();
    }
  }

  for (const button of root.querySelectorAll('[data-voice-for]')) {
    const input = root.getElementById(button.dataset.voiceFor);
    const status = root.getElementById(button.getAttribute('aria-describedby'));
    button.addEventListener('click', () => {
      if (active?.button === button) {
        stop(active);
        return;
      }
      const cloud = whisper && typeof sessionUser !== 'undefined' && sessionUser &&
        navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder;
      const local = !cloud && location.protocol!=='file:' && navigator.mediaDevices?.getUserMedia &&
        !!globalThis.MediaRecorder && !!globalThis.OfflineAudioContext && !!globalThis.Worker && !!globalThis.WebAssembly;
      if (!cloud && !local && !Recognition) {
        status.textContent = 'Голосовой ввод недоступен в этом браузере. Идею можно написать.';
        return;
      }
      cancel();
      const recognition = cloud || local ? speechRecorder(local) : new Recognition();
      const session = { cloud, local, recognition, button, status, parts: new Map() };
      active = session;
      recognition.lang = 'ru-RU';
      recognition.continuous = false;
      recognition.interimResults = false;
      button.textContent = 'Остановить';
      button.setAttribute('aria-pressed', 'true');
      status.textContent = cloud ? 'Запись будет отправлена в Whisper для расшифровки.' : local ? 'Включаю микрофон. Речь останется на устройстве.' : 'Включаю микрофон. Речь распознаёт браузер.';

      recognition.onstart = () => {
        if (active !== session || button.disabled) return;
        status.textContent = cloud ? 'Слушаю… Нажми «Остановить». Запись до 18 секунд отправится в Whisper.' : local ? 'Слушаю… Скажи идею и нажми «Остановить». До 18 секунд.' : 'Слушаю… Говори, когда будешь готов.';
        session.timer = setTimeout(() => stop(session), 18000);
      };
      recognition.onresult = event => {
        if (active !== session) return;
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          if (result.isFinal) session.parts.set(index, result[0].transcript);
        }
      };
      recognition.onerror = event => {
        finish(session, messages[event.error] || 'Не удалось распознать речь. Попробуй ещё раз или напиши идею.');
      };
      recognition.onend = () => {
        if (!finish(session, 'Не расслышал фразу. Попробуй ещё раз.')) return;
        const transcript = [...session.parts.values()].join(' ').replace(/\s+/gu, ' ').trim();
        if (!transcript) return;
        const separator = input.value && !/\s$/u.test(input.value) ? ' ' : '';
        const addition = separator + transcript;
        const available = input.maxLength < 0 ? addition.length : Math.max(0, input.maxLength - input.value.length);
        const accepted = addition.slice(0, available).trimEnd();
        if (!accepted.trim()) {
          status.textContent = 'Поле заполнено. Сократи текст, чтобы добавить ещё.';
          return;
        }
        input.value += accepted;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        status.textContent = accepted.length < addition.length
          ? 'Часть фразы не поместилась. Проверь текст.'
          : 'Готово. Проверь текст, его можно поправить.';
      };
      try {
        recognition.start();
      } catch {
        finish(session, 'Не удалось включить микрофон. Попробуй ещё раз.');
      }
    });
  }
  root.addEventListener('visibilitychange', () => { if (root.hidden) cancel(); });
  root.addEventListener('submit', cancel, true);
  return { cancel };
}
