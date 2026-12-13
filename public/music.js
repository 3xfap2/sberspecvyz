// Local synthesis keeps the soundtrack available offline, without audio downloads.
const gameMusic = (() => {
  const button = document.getElementById('gameSound');
  let context, timer, racing, active = false;
  let muted = false, changed=false;
  deviceStore.get('igrolab-muted').then(v=>{if(!changed){muted=v==='1';updateButton();if(muted)stop();}}).catch(()=>console.warn('Настройки звука недоступны'));

  function updateButton() {
    button.textContent = muted ? 'Звук выключен' : 'Звук включён';
    button.setAttribute('aria-pressed', String(!muted));
  }

  function note(frequency, start, duration, volume, waveform = 'sine', slide) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = waveform;
    oscillator.frequency.value = frequency;
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(slide, start + duration);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + Math.min(.035, duration / 5));
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(envelope).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  function stop() {
    clearInterval(timer);
    if (context) context.close();
    context = null;
  }

  function play() {
    if (!active || muted || document.hidden || !window.AudioContext || context) return;
    context = new AudioContext();
    const beat = 60 / (racing ? 126 : 72);
    const roots = racing ? [45, 41, 48, 43] : [50, 45, 47, 43];
    const melody = racing ? [0, 7, 12, 15, 12, 7, 10, 7] : [12, 19, 16, 23, 19, 14, 16, 7];
    const hz = key => 440 * 2 ** ((key - 69) / 12);
    let time = context.currentTime + .05, i = 0;
    function schedule() {
      time = Math.max(time, context.currentTime);
      while (time < context.currentTime + .2) {
        const root = roots[Math.floor(i / 8) % 4];
        if (racing) {
          if (i % 2 === 0) note(142, time, .19, .095, 'sine', 44);
          note(hz(root), time, beat * .48, .047, 'triangle');
          note(hz(root + 12 + melody[i % 8]), time, beat * .4, .024, 'triangle');
          if (i % 4 === 2) note(360, time, .09, .038, 'triangle', 108);
        } else {
          if (i % 8 === 0) {
            note(hz(root), time, beat * 5, .052);
            note(hz(root + 7), time, beat * 5, .028);
          }
          if (i % 2 === 0) note(hz(root + melody[(i / 2) % 8]), time, beat * 2.4, .031);
        }
        time += beat / 2;
        i++;
      }
    }
    schedule();
    timer = setInterval(schedule, 90);
  }

  button.addEventListener('click', () => {
    muted = !muted;
    changed=true; deviceStore.set('igrolab-muted', muted ? '1' : '0').catch(()=>console.warn('Не удалось сохранить звук'));
    updateButton();
    if (muted) stop();
    else play();
  });
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : play());
  const unlock = () => {
    const current = context;
    if (current?.state === 'suspended') {
      current.resume().catch(error => {
        // Changing stages can close the old context while resume is pending.
        if (current !== context && error.name === 'InvalidStateError') return;
        console.warn('Не удалось возобновить музыку', error);
      });
    }
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  updateButton();
  return {
    start(game, signal) {
      active = true;
      racing = game.template === 'race';
      signal.addEventListener('abort', () => { active = false; stop(); }, { once: true });
      play();
    },
    cue(event) {
      if (!context) return;
      const t = context.currentTime;
      if (typeof event==='number') note([0,523,659,784,880,1047][event]||659,t,.36,.065);
      else if (event === 'bump') note(170, t, .25, .085, 'triangle', 52);
      else {
        note(659, t, .16, .04);
        note(988, t + .08, .24, .035);
      }
    }
  };
})();
