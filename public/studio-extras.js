'use strict';

function gameKind(game) {
  if (game.program) return 'Свои правила · 3D';
  if (game.template === 'expedition') return '3D-экспедиция';
  if (game.template === 'flight') return 'Авиаслалом';
  if (game.template === 'survival') return '3D-выживание';
  if (game.template === 'puzzle') return 'Головоломка';
  if (game.template === 'race') return '3D-гонка';
  if (game.template === 'islands') return '3D-паркур';
  return game.mode === 'patrol' ? '3D-патруль' : '3D-квест';
}

const themeCovers = {
  forest: './assets/fire-fox.webp',
  ocean: './assets/crab-castle.webp',
  space: './assets/space-cat.webp',
  candy: './assets/toyland-mobile.webp',
};

const scenePreviews = new Map();

function capturePreview(id, canvas) {
  const shot = document.createElement('canvas');
  shot.width = 480;
  shot.height = 270;
  const scale = Math.max(shot.width / canvas.width, shot.height / canvas.height);
  const w = canvas.width * scale, h = canvas.height * scale;
  shot.getContext('2d').drawImage(canvas, (shot.width - w) / 2, (shot.height - h) / 2, w, h);
  scenePreviews.delete(id);
  if (scenePreviews.size >= 24) scenePreviews.delete(scenePreviews.keys().next().value);
  scenePreviews.set(id, shot.toDataURL('image/webp', .82));
}

function showGameCover(element, game, draftId) {
  element.querySelectorAll('.game-cover-image').forEach(image => image.remove());
  const scene = ['race','islands','puzzle','survival'].includes(game.template) ? game.template :
    ['snow','desert'].includes(game.world?.biome) ? game.world.biome : null;
  const openCover = {expedition:'./assets/landing-fox.webp',flight:'./assets/cover-islands.webp'}[game.template];
  const fallback = scenePreviews.get(draftId) || openCover || (scene ? './assets/cover-' + scene + '.webp' : themeCovers[game.theme]);
  if (!fallback) return;
  element.classList.add('has-game-cover');

  function addImage(url) {
    const image = new Image();
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.className = 'game-cover-image';
    image.addEventListener('load', () => image.classList.add('is-ready'));
    image.src = url;
    element.appendChild(image);
    return image;
  }

  addImage(fallback);
  if (location.protocol === 'file:' || !/^[a-f0-9]{32}$/u.test(game.coverId ?? '')) return;
  const url = '/api/v1/game-covers/' + game.coverId + '.webp';
  const generated = addImage(url);
  const delays = [2500, 7000, 14000, 24000, 42000];
  generated.addEventListener('error', () => {
    const delay = delays.shift();
    if (!delay) return;
    setTimeout(() => {
      if (generated.isConnected) generated.src = url + '?wait=' + delays.length;
    }, delay);
  });
}

function setupStudioControls({
  gameApi,
  loadUser,
  getConfirmedHistory,
  getUnclaimedDraftsCount,
  claimLegacyDrafts,
  saveGeneratedGame,
  setBusy,
  isBusy,
}) {
  let selectedDifficulty = 'normal';

  const difficultyButtons = [...document.querySelectorAll('[data-create-difficulty]')];
  const surpriseBtn = document.getElementById('surpriseMeBtn');
  const createSubmitBtn = document.getElementById('cabCreateSubmit');
  const genBar = document.getElementById('cabGenBar');
  const createFeedback = document.getElementById('cabCreateFeedback');

  const legacyBanner = document.getElementById('legacyDraftsBanner');
  const claimLegacyBtn = document.getElementById('claimLegacyDraftsBtn');

  const quizForm = document.getElementById('surpriseQuiz');
  const quizProgress = document.getElementById('surpriseProgress');
  const quizCloseBtn = document.getElementById('surpriseCloseBtn');
  const quizQuestion = document.getElementById('surpriseQuestion');
  const quizOptions = document.getElementById('surpriseOptions');
  const quizAnswer = document.getElementById('surpriseAnswer');
  const quizBackBtn = document.getElementById('surpriseBackBtn');
  const quizNextBtn = document.getElementById('surpriseNextBtn');
  const quizStatus = document.getElementById('surpriseStatus');

  const quizState = {
    author: null,
    questions: [],
    step: 0,
    answers: ['', '', ''],
  };

  function syncChoices() {
    for (const btn of difficultyButtons) {
      const active = btn.dataset.createDifficulty === selectedDifficulty;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  for (const btn of difficultyButtons) {
    btn.addEventListener('click', () => {
      selectedDifficulty = btn.dataset.createDifficulty;
      syncChoices();
    });
  }

  function refreshLegacyBanner() {
    if (!legacyBanner) return;
    const count = loadUser()?.login ? getUnclaimedDraftsCount() : 0;
    legacyBanner.hidden = count === 0;
  }

  if (claimLegacyBtn) {
    claimLegacyBtn.addEventListener('click', async () => {
      try{await claimLegacyDrafts();}catch(e){createFeedback.textContent=e.message;return;}
      refreshLegacyBanner();
      createFeedback.textContent = 'Черновики привязаны к твоему профилю и учитываются в «Удиви меня».';
      createFeedback.className = 'studio-feedback studio-feedback--ok';
    });
  }

  function lockButtons(locked) {
    setBusy(locked);
    surpriseBtn.disabled = locked;
    createSubmitBtn.disabled = locked;
    quizNextBtn.disabled = locked;
    quizBackBtn.disabled = locked;
    quizCloseBtn.disabled = locked;
  }

  function renderQuizStep() {
    const current = quizState.questions[quizState.step];
    if (!current) return;
    quizProgress.textContent = `${quizState.step + 1} из 3`;
    quizQuestion.textContent = current.question;
    quizAnswer.value = quizState.answers[quizState.step] || '';
    quizBackBtn.hidden = quizState.step === 0;
    quizNextBtn.textContent = quizState.step === 2 ? 'Создать игру →' : 'Далее →';
    quizOptions.replaceChildren();
    for (const optionText of current.options) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'prompt-chip' + (quizAnswer.value === optionText ? ' is-selected' : '');
      chip.dataset.surpriseOption = optionText;
      chip.textContent = optionText;
      chip.addEventListener('click', () => {
        quizAnswer.value = optionText;
        quizState.answers[quizState.step] = optionText;
        quizStatus.textContent = '';
        for (const other of quizOptions.querySelectorAll('.prompt-chip')) {
          other.classList.toggle('is-selected', other === chip);
        }
      });
      quizOptions.appendChild(chip);
    }
  }

  quizAnswer.addEventListener('input', () => {
    quizState.answers[quizState.step] = quizAnswer.value;
    const trimmed = quizAnswer.value.trim();
    for (const chip of quizOptions.querySelectorAll('.prompt-chip')) {
      chip.classList.toggle('is-selected', chip.dataset.surpriseOption === trimmed);
    }
  });

  quizBackBtn.addEventListener('click', () => {
    if (isBusy() || quizState.step === 0) return;
    quizState.answers[quizState.step] = quizAnswer.value.trim();
    quizState.step -= 1;
    quizStatus.textContent = '';
    renderQuizStep();
  });

  quizCloseBtn.addEventListener('click', () => {
    if (isBusy()) return;
    quizForm.hidden = true;
    quizStatus.textContent = '';
  });

  async function runSurpriseWithHistory(login, history) {
    quizForm.hidden = true;
    createFeedback.className = 'studio-feedback';
    createFeedback.textContent = '';
    genBar.classList.add('is-running');
    try {
      const result = await gameApi('game-surprise', {
        author: login,
        history,
        difficulty: selectedDifficulty,
      });
      if (loadUser()?.login !== login) return;
      const label = result.game.title || 'Игра-сюрприз';
      await saveGeneratedGame(label, result);
      createFeedback.textContent = 'Игра-сюрприз сохранена в «Моих играх».';
      createFeedback.className = 'studio-feedback studio-feedback--ok';
    } catch (failure) {
      createFeedback.textContent = failure instanceof TypeError
        ? 'Сервер недоступен. Попробуй ещё раз.'
        : failure.message;
    } finally {
      genBar.classList.remove('is-running');
    }
  }

  async function openThreeQuestions(login) {
    createFeedback.className = 'studio-feedback';
    createFeedback.textContent = '';
    quizStatus.textContent = '';
    try {
      const result = await gameApi('game-surprise', {
        action: 'questions',
        difficulty: selectedDifficulty,
      });
      if (loadUser()?.login !== login) return;
      quizState.author = login;
      quizState.questions = result.questions;
      quizState.step = 0;
      quizState.answers = ['', '', ''];
      quizForm.hidden = false;
      renderQuizStep();
      if (quizForm.getClientRects().length) quizQuestion.focus({ preventScroll: true });
    } catch (failure) {
      createFeedback.textContent = failure instanceof TypeError
        ? 'Сервер недоступен. Попробуй ещё раз.'
        : failure.message;
    }
  }

  surpriseBtn.addEventListener('click', async () => {
    if (isBusy()) return;
    const login = loadUser()?.login;
    if (!login) return;
    lockButtons(true);
    try {
      const history = await getConfirmedHistory(login);
      if (loadUser()?.login !== login) return;
      if (history.length > 0) await runSurpriseWithHistory(login, history);
      else await openThreeQuestions(login);
    } finally {
      lockButtons(false);
    }
  });

  quizForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (isBusy()) return;
    const login = loadUser()?.login;
    if (!login || login !== quizState.author) {
      quizForm.hidden = true;
      return;
    }
    const answer = quizAnswer.value.trim().replace(/\s+/gu, ' ');
    if (!answer) {
      quizStatus.textContent = 'Выбери готовый вариант или напиши короткий ответ.';
      quizAnswer.focus();
      return;
    }
    quizState.answers[quizState.step] = answer;
    if (quizState.step < 2) {
      quizState.step += 1;
      quizStatus.textContent = '';
      renderQuizStep();
      if (quizForm.getClientRects().length) quizQuestion.focus({ preventScroll: true });
      return;
    }

    lockButtons(true);
    quizStatus.textContent = '';
    genBar.classList.add('is-running');
    try {
      const answers = quizState.answers.map(item => item.trim().replace(/\s+/gu, ' '));
      const result = await gameApi('game-surprise', {
        author: login,
        answers,
        difficulty: selectedDifficulty,
      });
      if (loadUser()?.login !== login) return;
      const ideaLabel = result.prompt || result.game.title || answers.join(' · ');
      quizForm.hidden = true;
      quizState.answers = ['', '', ''];
      quizState.step = 0;
      await saveGeneratedGame(ideaLabel, result);
      createFeedback.textContent = 'Игра-сюрприз сохранена в «Моих играх».';
      createFeedback.className = 'studio-feedback studio-feedback--ok';
    } catch (failure) {
      quizStatus.textContent = failure instanceof TypeError
        ? 'Сервер недоступен. Ответы сохранены — нажми «Создать игру →», чтобы повторить.'
        : failure.message;
    } finally {
      genBar.classList.remove('is-running');
      lockButtons(false);
    }
  });

  syncChoices();
  return {
    getChoices: () => ({ difficulty: selectedDifficulty }),
    refreshLegacyBanner,
    lockButtons,
  };
}

function setupInspiration({ gameApi, openWorkspace }) {
  const lookup = document.getElementById('inspirationLookup');
  const referenceInput = document.getElementById('gameReference');
  const status = document.getElementById('inspirationStatus');
  const answers = document.getElementById('inspirationAnswers');
  const title = document.getElementById('inspirationTitle');
  const description = document.getElementById('inspirationDescription');
  const liked = document.getElementById('inspirationLiked');
  const borrow = document.getElementById('inspirationBorrow');
  const send = lookup.querySelector('button[type=submit]');
  referenceInput.addEventListener('input', () => {
    answers.hidden = true;
    status.textContent = '';
  });

  lookup.addEventListener('submit', async event => {
    event.preventDefault();
    if (send.disabled) return;
    const reference = referenceInput.value.trim();
    if (!reference) {
      status.textContent = 'Введи название игры или ссылку Roblox.';
      return;
    }

    send.disabled = true;
    answers.hidden = true;
    status.textContent = 'Подбираем вопросы…';
    try {
      const result = await gameApi('game-inspiration', { reference });
      if (reference !== referenceInput.value.trim()) return;
      title.textContent = result.title;
      description.textContent = result.description || '';
      description.hidden = !result.description;
      document.getElementById('inspirationLikedLabel').textContent = result.questions.liked;
      document.getElementById('inspirationBorrowLabel').textContent = result.questions.borrow;
      liked.value = '';
      borrow.value = '';
      status.textContent = result.notice || '';
      answers.hidden = false;
      if (lookup.getClientRects().length) title.focus();
    } catch (failure) {
      if (reference === referenceInput.value.trim()) {
        status.textContent = failure instanceof TypeError ? 'Сервер недоступен. Попробуй ещё раз.' : failure.message;
      }
    } finally {
      send.disabled = false;
    }
  });

  answers.addEventListener('submit', event => {
    event.preventDefault();
    if (answers.hidden) return;
    const like = liked.value.trim().replace(/\s+/gu, ' ');
    const take = borrow.value.trim().replace(/\s+/gu, ' ');
    if (!like || !take) {
      status.textContent = 'Ответь на оба вопроса, чтобы перенести идею.';
      (like ? borrow : liked).focus();
      return;
    }
    openWorkspace('cabinet', 'create', 'Моя игра: ' + take + '. Что понравилось: ' + like);
  });
}
