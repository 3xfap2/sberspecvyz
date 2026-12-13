'use strict';

function setupMessengerUI(deps) {
  const {
    loadUser,
    signOut,
    loadDrafts,
    formatDate,
    gameApi,
    openGameModal,
    closeGameModal,
    openWorkspace,
    goToScreen,
    onRemix,
    onOpenOrigin,
  } = deps;

  const MODE_NAMES = {
    quest: 'Квест',
    patrol: 'Патруль',
  };
  const DIFFICULTY_NAMES = {
    easy: 'лёгкая',
    normal: 'обычная',
    hard: 'сложная',
  };

  const THEME_NAMES = {
    snow: 'Ледяная долина', desert: 'Пески', city: 'Мегаполис', volcano: 'Вулкан',
    forest: 'Лесная тропа',
    space: 'Звёздная станция',
    ocean: 'Подводный замок',
    candy: 'Сладкий остров',
  };
  const HERO_LABELS = {
    fox: 'Лиса',
    robot: 'Робот',
    crab: 'Краб',
    cat: 'Кот',
  };
  const HERO_BADGES = {
    fox: '🦊',
    robot: '🤖',
    crab: '🦀',
    cat: '🐱',
  };
  const ITEM_LABELS = {
    egg: 'яиц', key: 'ключей',
    crystal: 'кристаллов',
    shell: 'ракушек',
    candy: 'конфет',
    star: 'звёзд',
  };
  const MISSION_LABELS = {
    collect: 'Собрать находки',
    rescue: 'Спасти друга',
    deliver: 'Доставить к порталу',
  };
  const state = {
    view: 'feed',
    authorFilter: null,
    posts: [],
    profiles: Object.create(null),
    catalogGames: [],
    attachableGames: new Map(),
    selectedGameKey: '',
    loading: false,
  };

  const els = {
    miniProfileBtn: document.getElementById('fbMiniProfileBtn'),
    miniAvatar: document.getElementById('fbMiniAvatar'),
    miniUserName: document.getElementById('fbMiniUserName'),
    navButtons: [...document.querySelectorAll('[data-fb-nav]')],
    goMyGamesBtn: document.getElementById('fbGoMyGamesBtn'),
    goCreateGameBtn: document.getElementById('fbGoCreateGameBtn'),
    profilePanel: document.getElementById('fbProfilePanel'),
    profileCover: document.getElementById('fbProfileCover'),
    profileAvatar: document.getElementById('fbProfileAvatar'),
    profileName: document.getElementById('fbProfileName'),
    profileBio: document.getElementById('fbProfileBio'),
    toggleEditProfile: document.getElementById('fbToggleEditProfile'),
    logoutBtn: document.getElementById('fbLogoutBtn'),
    logoutFeedback: document.getElementById('fbLogoutFeedback'),
    profileForm: document.getElementById('fbProfileForm'),
    avatarFile: document.getElementById('fbAvatarFile'),
    avatarPreview: document.getElementById('fbAvatarPreview'),
    saveProfile: document.getElementById('fbSaveProfileBtn'),
    nicknameInput: document.getElementById('fbNicknameInput'),
    bioInput: document.getElementById('fbBioInput'),
    cancelProfileEdit: document.getElementById('fbCancelProfileEdit'),
    profileFeedback: document.getElementById('fbProfileFeedback'),
    avatarChoices: [...document.querySelectorAll('[data-avatar-choice]')],
    statPosts: document.getElementById('fbStatPosts'),
    statGames: document.getElementById('fbStatGames'),
    statLikes: document.getElementById('fbStatLikes'),
    statComments: document.getElementById('fbStatComments'),
    profileDrafts: document.getElementById('fbProfileDrafts'),
    composerAvatar: document.getElementById('fbComposerAvatar'),
    composerForm: document.getElementById('fbComposerForm'),
    postInput: document.getElementById('fbPostInput'),
    attachedCard: document.getElementById('fbAttachedCard'),
    attachedCover: document.getElementById('fbAttachedCover'),
    attachedTitle: document.getElementById('fbAttachedTitle'),
    attachedMeta: document.getElementById('fbAttachedMeta'),
    detachGameBtn: document.getElementById('fbDetachGameBtn'),
    gamePicker: document.getElementById('fbGamePicker'),
    publishBtn: document.getElementById('fbPublishBtn'),
    composerFeedback: document.getElementById('fbComposerFeedback'),
    streamTitle: document.getElementById('fbStreamTitle'),
    resetFilterBtn: document.getElementById('fbResetFilterBtn'),
    feedList: document.getElementById('fbFeedList'),
    popularList: document.getElementById('fbPopularList'),
    authorsList: document.getElementById('fbAuthorsList'),
  };

  let chosenAvatar = 'fox';
  let avatarImage;
  let avatarPreparation;

  function localStarterState() {
    const now = 1765400000000;
    return {
      posts: [
        {
          id: 'seed-space-station',
          author: 'Миша_9',
          text: 'Собрал космический квест со звёздами и порталом! Попробуйте донести все 5 звёзд до выхода.',
          game: {
            title: 'Космо-кот и звёздный портал',
            story: 'Собери 5 звёзд на орбитальной станции и отнеси их к порталу.',
            theme: 'space', hero: 'cat', item: 'star', mission: 'deliver', count: 5, obstacles: 2, speed: 4,
          },
          likes: ['Алиса_Лис', 'Тёма_8бит'],
          comments: [{
            id: 'seed-comment-1',
            author: 'Алиса_Лис',
            text: 'Дошла до портала со второй попытки! Космо-кот очень быстрый.',
            createdAt: now - 1800000,
          }],
          createdAt: now - 3600000,
        },
        {
          id: 'seed-forest-trail',
          author: 'Алиса_Лис',
          text: 'Спрятала ключи на лесной тропе. Кто найдёт все четыре?',
          game: {
            title: 'Тайна лесной тропы',
            story: 'Отыщи все лесные ключи, спрятанные у тропы и старой лодки.',
            theme: 'forest', hero: 'fox', item: 'key', mission: 'collect', count: 4, obstacles: 2, speed: 3,
          },
          likes: ['Миша_9'],
          comments: [],
          createdAt: now - 7200000,
        },
      ],
      profiles: {
        'Миша_9': { author: 'Миша_9', avatar: 'cat', bio: 'Строю космические станции и порталы.' },
        'Алиса_Лис': { author: 'Алиса_Лис', avatar: 'fox', bio: 'Придумываю лесные тайны и секреты.' },
      },
    };
  }

  async function messengerRequest(subpath = '', body) {
    if (location.protocol !== 'file:') {
      return gameApi(subpath ? 'messenger/' + subpath : 'messenger', body);
    }
    if (!subpath) return localStarterState();
    throw new Error('Запусти Игролаб через сервер, чтобы пользоваться лентой и профилем.');
  }

  function currentLogin() {
    return loadUser()?.login || '';
  }

  function profileFor(author) {
    return state.profiles[author] || { author, avatar: 'fox', bio: '' };
  }

  function displayName(author) {
    return profileFor(author).nickname || author;
  }

  function avatarInitials(author, hero) {
    if (hero && HERO_BADGES[hero]) return HERO_BADGES[hero];
    const clean = (author || 'И').trim();
    return clean.slice(0, 2).toUpperCase();
  }

  function avatarUrl(id) {
    return /^[a-f0-9]{32}$/u.test(id ?? '') ? '/api/v1/messenger/avatars/' + id + '.jpg' : '';
  }

  function paintAvatar(element, author) {
    const profile = profileFor(author);
    const hero = profile.avatar || 'fox';
    element.dataset.hero = hero;
    element.textContent = avatarInitials(author, profile.avatar);
    element.title = `${displayName(author)} · ${HERO_LABELS[hero] || 'Игрок'}`;
    const url = avatarUrl(profile.avatarId);
    if (url) {
      const image = document.createElement('img');
      image.alt = '';
      image.decoding = 'async';
      image.hidden = true;
      image.addEventListener('load', () => { image.hidden = false; }, { once: true });
      image.src = url;
      element.appendChild(image);
    }
  }

  function gameMetaSummary(game) {
    const theme = THEME_NAMES[game.world?.biome] || THEME_NAMES[game.theme] || '3D-мир';
    const hero = HERO_LABELS[game.hero] || 'Герой';
    const mode = game.mode === 'patrol' ? 'patrol' : 'quest';
    const diff = DIFFICULTY_NAMES[game.difficulty] || 'обычная';
    if (['program','flight','expedition','survival','puzzle'].includes(game.template)) return gameKind(game) + ' · ' + diff;
    if (game.template === 'race') return 'Гонка · Ворот: ' + game.count;
    if (game.template === 'islands') return 'Паркур · Прыжков: ' + game.count;
    if (mode === 'patrol') {
      return `${theme} · Патруль (${diff}) · Герой: ${hero}`;
    }
    const mission = MISSION_LABELS[game.mission] || 'Квест';
    const items = ITEM_LABELS[game.item] || 'предметов';
    const removed = Object.entries(game.objectEdits || {})
      .filter(([id, edit]) => id.startsWith('item-') && edit?.removed).length;
    const total = Math.max(1, (game.count || 1) - removed);
    return `${theme} · ${MODE_NAMES[mode]} (${diff}) · Герой: ${hero} · ${mission} (${total} ${items})`;
  }

  function collectAttachableGames() {
    const map = new Map();
    const login = currentLogin();
    for (const draft of loadDrafts()) {
      if (draft?.gameSpec) {
        const key = 'draft:' + draft.id;
        map.set(key, {
          key,
          draftId: draft.id,
          label: `${draft.gameSpec.title} (черновик v${draft.version || 1})`,
          game: draft.gameSpec,
          remixOf: draft.remixOf || null,
        });
      }
    }
    if (login) {
      for (const item of state.catalogGames) {
        if (item?.author === login && item?.game) {
          const duplicate = [...map.values()].some(entry => JSON.stringify(entry.game) === JSON.stringify(item.game));
          if (!duplicate) {
            const key = 'catalog:' + item.id;
            map.set(key, { key, label: `${item.game.title} (опубликована)`, game: item.game, remixOf: item.remixOf || null });
          }
        }
      }
      for (const post of state.posts) {
        if (post.author === login && post.game) {
          const duplicate = [...map.values()].some(entry => JSON.stringify(entry.game) === JSON.stringify(post.game));
          if (!duplicate) {
            const key = 'post:' + post.id;
            map.set(key, { key, label: `${post.game.title} (из ленты)`, game: post.game, remixOf: post.remixOf || null });
          }
        }
      }
    }
    state.attachableGames = map;
  }

  function syncGamePicker(preferredKey) {
    collectAttachableGames();
    const previous = preferredKey !== undefined ? preferredKey : state.selectedGameKey;
    els.gamePicker.replaceChildren(new Option('Без игры — только текст', ''));
    for (const entry of state.attachableGames.values()) {
      els.gamePicker.add(new Option(entry.label, entry.key));
    }
    state.selectedGameKey = state.attachableGames.has(previous) ? previous : '';
    els.gamePicker.value = state.selectedGameKey;
    renderAttachedPreview();
  }

  function renderAttachedPreview() {
    const entry = state.attachableGames.get(state.selectedGameKey);
    if (!entry) {
      els.attachedCard.hidden = true;
      return;
    }
    els.attachedCard.hidden = false;
    els.attachedCover.dataset.theme = entry.game.theme;
    showGameCover(els.attachedCover, entry.game);
    els.attachedTitle.textContent = entry.game.title;
    els.attachedMeta.textContent = gameMetaSummary(entry.game);
  }

  function syncLeftIdentity() {
    const login = currentLogin() || 'Гость';
    const name = displayName(login);
    els.miniUserName.textContent = name;
    paintAvatar(els.miniAvatar, login);
    paintAvatar(els.composerAvatar, login);
    els.postInput.placeholder = 'Чем хочешь поделиться?';
  }

  function syncNavState() {
    for (const button of els.navButtons) {
      const active = !state.authorFilter && button.dataset.fbNav === state.view;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    els.miniProfileBtn.classList.toggle('is-active', !state.authorFilter && state.view === 'profile');
  }

  function renderProfileSection() {
    const show = !state.authorFilter && state.view === 'profile';
    els.profilePanel.hidden = !show;
    if (!show) return;

    const login = currentLogin();
    const profile = profileFor(login);
    els.profileCover.dataset.hero = profile.avatar || 'fox';
    paintAvatar(els.profileAvatar, login);
    els.profileName.textContent = displayName(login);
    els.profileBio.textContent = profile.bio || 'Автор 3D-игр в Игролабе. Добавь пару слов о своих любимых мирах!';

    const myPosts = state.posts.filter(post => post.author === login);
    const myGamesCount = myPosts.filter(post => Boolean(post.game)).length;
    const myLikesCount = myPosts.reduce((sum, post) => sum + post.likes.length, 0);
    const myCommentsCount = myPosts.reduce((sum, post) => sum + post.comments.length, 0);

    els.statPosts.textContent = String(myPosts.length);
    els.statGames.textContent = String(myGamesCount);
    els.statLikes.textContent = String(myLikesCount);
    els.statComments.textContent = String(myCommentsCount);

    els.profileDrafts.replaceChildren();
    const drafts = loadDrafts().filter(draft => draft?.gameSpec);
    if (!drafts.length) {
      const empty = document.createElement('div');
      empty.className = 'fb-drafts-empty';
      const note = document.createElement('p');
      note.textContent = 'У тебя пока нет сохранённых 3D-черновиков в профиле.';
      const createBtn = document.createElement('button');
      createBtn.type = 'button';
      createBtn.className = 'btn btn--accent btn--sm';
      createBtn.textContent = 'Создать 3D-игру →';
      createBtn.addEventListener('click', () => openWorkspace('cabinet', 'create'));
      empty.append(note, createBtn);
      els.profileDrafts.appendChild(empty);
      return;
    }

    for (const draft of drafts) {
      const row = document.createElement('div');
      row.className = 'fb-profile-draft';

      const badge = document.createElement('span');
      badge.className = 'fb-mini-cover';
      badge.dataset.theme = draft.gameSpec.theme;
      badge.textContent = '3D';

      const info = document.createElement('div');
      info.className = 'fb-profile-draft-info';
      const title = document.createElement('strong');
      title.textContent = draft.gameSpec.title;
      const meta = document.createElement('span');
      meta.textContent = gameMetaSummary(draft.gameSpec);
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'fb-profile-draft-actions';

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'btn btn--outline btn--sm';
      playBtn.textContent = 'Играть';
      playBtn.addEventListener('click', () => openGameModal({
        title: draft.gameSpec.title,
        badge: `${gameKind(draft.gameSpec)} · Версия ${draft.version || 1}`,
        gameSpec: draft.gameSpec,
        draftId: draft.id,
        version: draft.version || 1,
      }));

      const shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'btn btn--accent btn--sm';
      shareBtn.dataset.profileShareDraft = draft.id;
      shareBtn.textContent = 'В ленту';
      shareBtn.addEventListener('click', () => {
        syncGamePicker('draft:' + draft.id);
        els.composerFeedback.textContent = `Игра «${draft.gameSpec.title}» прикреплена к новому посту.`;
        els.postInput.focus();
      });

      actions.append(playBtn, shareBtn);
      row.append(badge, info, actions);
      els.profileDrafts.appendChild(row);
    }
  }

  function filteredPosts() {
    if (state.authorFilter) {
      return state.posts.filter(post => post.author === state.authorFilter);
    }
    if (state.view === 'profile') {
      const login = currentLogin();
      return state.posts.filter(post => post.author === login);
    }
    if (state.view === 'games') {
      return state.posts.filter(post => post.game && post.author !== currentLogin());
    }
    return state.posts;
  }

  function updateStreamHeading() {
    if (state.authorFilter) {
      els.streamTitle.textContent = `Публикации автора ${displayName(state.authorFilter)}`;
      els.resetFilterBtn.hidden = false;
      return;
    }
    els.resetFilterBtn.hidden = true;
    if (state.view === 'profile') els.streamTitle.textContent = 'Мои публикации в ленте';
    else if (state.view === 'games') els.streamTitle.textContent = 'Игры других детей в ленте';
    else els.streamTitle.textContent = 'Лента сообщества';
  }

  function launchPostGame(post) {
    if (!post.game) return;
    const kind = gameKind(post.game);
    openGameModal({
      title: post.game.title,
      badge: `${kind} · ${displayName(post.author)}`,
      gameSpec: post.game,
      publicationId: post.id,
      remixOf: post.remixOf || null,
    });
  }

  function updatePostInState(updatedPost) {
    const idx = state.posts.findIndex(item => item.id === updatedPost.id);
    if (idx !== -1) state.posts[idx] = updatedPost;
    else state.posts.unshift(updatedPost);
  }

  function buildPostCard(post) {
    const login = currentLogin();
    const isLiked = Boolean(login && post.likes.includes(login));

    const card = document.createElement('article');
    card.className = 'fb-card fb-post';
    card.dataset.postId = post.id;

    const head = document.createElement('header');
    head.className = 'fb-post-head';

    const authorBtn = document.createElement('button');
    authorBtn.type = 'button';
    authorBtn.className = 'fb-author-trigger';
    const avatar = document.createElement('span');
    avatar.className = 'fb-avatar';
    paintAvatar(avatar, post.author);

    const authorMeta = document.createElement('span');
    authorMeta.className = 'fb-post-author-meta';
    const authorName = document.createElement('strong');
    authorName.className = 'fb-post-author';
    authorName.textContent = displayName(post.author);
    const postTime = document.createElement('span');
    postTime.className = 'fb-post-time';
    postTime.textContent = formatDate(post.createdAt);
    authorMeta.append(authorName, postTime);
    authorBtn.append(avatar, authorMeta);
    authorBtn.addEventListener('click', () => {
      if (post.author === currentLogin()) {
        showView('profile');
      } else {
        state.authorFilter = post.author;
        renderAll();
      }
    });

    head.appendChild(authorBtn);
    if (post.game) {
      const kindTag = document.createElement('span');
      kindTag.className = 'fb-post-tag';
      kindTag.textContent = (THEME_NAMES[post.game.world?.biome] || THEME_NAMES[post.game.theme]) || '3D-квест';
      head.appendChild(kindTag);
    }
    card.appendChild(head);

    if (post.text) {
      const bodyText = document.createElement('p');
      bodyText.className = 'fb-post-text';
      bodyText.textContent = post.text;
      card.appendChild(bodyText);
    }

    if (post.game) {
      const attachment = document.createElement('div');
      attachment.className = 'fb-game-box';

      const cover = document.createElement('div');
      cover.className = 'published-cover fb-game-cover';
      cover.dataset.theme = post.game.theme;
      const coverTag = document.createElement('span');
      coverTag.className = 'fb-cover-label';
      const prefix = post.game.mode === 'patrol' ? '3D-патруль' : '3D';
      coverTag.textContent = `${prefix} · ${(THEME_NAMES[post.game.world?.biome] || THEME_NAMES[post.game.theme]) || 'Квест'}`;
      const coverHero = document.createElement('strong');
      coverHero.className = 'fb-cover-title';
      coverHero.textContent = post.game.title;
      cover.append(coverTag);
      showGameCover(cover, post.game);

      const details = document.createElement('div');
      details.className = 'fb-game-details';

      const info = document.createElement('div');
      info.className = 'fb-game-info';
      const story = document.createElement('p');
      story.className = 'fb-game-story';
      story.textContent = post.game.story;
      const specs = document.createElement('p');
      specs.className = 'fb-game-specs';
      specs.textContent = gameMetaSummary(post.game);
      const description = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'Об игре';
      description.append(summary, story, specs);
      info.append(coverHero, description);

      const btns = document.createElement('div');
      btns.className = 'fb-game-btns';

      const remixBtn = document.createElement('button');
      remixBtn.type = 'button';
      remixBtn.className = 'btn btn--outline btn--sm fb-remix-btn';
      remixBtn.dataset.remixPost = post.id;
      remixBtn.textContent = 'Сделать по-своему';

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'btn btn--accent btn--sm fb-play-btn';
      playBtn.dataset.playPost = post.id;
      playBtn.setAttribute('aria-label', `Играть в «${post.game.title}» автора ${displayName(post.author)}`);
      playBtn.textContent = 'Играть';
      playBtn.addEventListener('click', () => launchPostGame(post));

      btns.append(remixBtn, playBtn);
      details.append(info, btns);
      attachment.append(cover, details);

      if (post.remixOf) {
        const originBar = document.createElement('div');
        originBar.className = 'fb-remix-origin';
        const originRow = document.createElement('div');
        originRow.className = 'fb-remix-origin-row';
        const originText = document.createElement('span');
        const originAuthor = post.remixOf.nickname || displayName(post.remixOf.author);
        originText.textContent = `По мотивам игры «${post.remixOf.title}» · Автор: ${originAuthor}`;
        const originBtn = document.createElement('button');
        originBtn.type = 'button';
        originBtn.className = 'quest-origin-link';
        originBtn.dataset.openOrigin = post.remixOf.id;
        originBtn.textContent = 'Исходная игра →';
        const originFeedback = document.createElement('p');
        originFeedback.className = 'fb-feedback fb-origin-feedback';
        originFeedback.setAttribute('role', 'status');
        originBtn.addEventListener('click', () => onOpenOrigin?.(post.remixOf, originFeedback));
        originRow.append(originText, originBtn);
        originBar.append(originRow, originFeedback);
        attachment.appendChild(originBar);
      }

      card.appendChild(attachment);
    }

    const statsRow = document.createElement('div');
    statsRow.className = 'fb-post-stats';
    const likesStat = document.createElement('span');
    likesStat.className = 'fb-likes-stat';
    likesStat.dataset.likesCount = String(post.likes.length);
    likesStat.textContent = `♥ Нравится: ${post.likes.length}`;
    const commentsStat = document.createElement('span');
    commentsStat.className = 'fb-comments-stat';
    commentsStat.dataset.commentsCount = String(post.comments.length);
    commentsStat.textContent = `Комментарии: ${post.comments.length}`;
    statsRow.append(likesStat, commentsStat);
    card.appendChild(statsRow);

    const actionsBar = document.createElement('div');
    actionsBar.className = 'fb-post-actions';

    const likeBtn = document.createElement('button');
    likeBtn.type = 'button';
    likeBtn.className = 'fb-action-btn' + (isLiked ? ' is-liked' : '');
    likeBtn.dataset.likePost = post.id;
    likeBtn.setAttribute('aria-pressed', String(isLiked));
    likeBtn.textContent = isLiked ? '♥ Мне нравится' : '♡ Нравится';

    const commentFocusBtn = document.createElement('button');
    commentFocusBtn.type = 'button';
    commentFocusBtn.className = 'fb-action-btn';
    commentFocusBtn.dataset.focusComment = post.id;
    commentFocusBtn.textContent = 'Комментировать';

    actionsBar.append(likeBtn, commentFocusBtn);


    card.appendChild(actionsBar);

    const commentsWrap = document.createElement('div');
    commentsWrap.className = 'fb-comments';

    const commentsList = document.createElement('div');
    commentsList.className = 'fb-comment-list';
    for (const comment of post.comments) {
      commentsList.appendChild(buildCommentNode(comment));
    }

    const commentForm = document.createElement('form');
    commentForm.className = 'fb-comment-form';
    commentForm.noValidate = true;

    const myMini = document.createElement('span');
    myMini.className = 'fb-avatar fb-avatar--sm';
    paintAvatar(myMini, login || 'Гость');

    const commentInput = document.createElement('input');
    commentInput.type = 'text';
    commentInput.className = 'text-input fb-comment-input';
    commentInput.maxLength = 240;
    commentInput.placeholder = 'Написать комментарий...';
    commentInput.setAttribute('aria-label', `Комментарий к посту автора ${displayName(post.author)}`);

    const commentSubmit = document.createElement('button');
    commentSubmit.type = 'submit';
    commentSubmit.className = 'btn btn--dark btn--sm fb-comment-submit';
    commentSubmit.textContent = 'Отправить';

    commentForm.append(myMini, commentInput, commentSubmit);

    const commentFeedback = document.createElement('p');
    commentFeedback.className = 'fb-feedback fb-comment-feedback';
    commentFeedback.setAttribute('role', 'status');

    commentsWrap.append(commentsList, commentForm, commentFeedback);
    card.appendChild(commentsWrap);

    commentFocusBtn.addEventListener('click', () => commentInput.focus());
    const remixBtn = card.querySelector('[data-remix-post]');
    if (remixBtn) {
      remixBtn.addEventListener('click', () => onRemix?.(post.id, commentFeedback));
    }

    likeBtn.addEventListener('click', async () => {
      if (!currentLogin()) {
        openWorkspace('messenger');
        return;
      }
      if (likeBtn.disabled) return;
      likeBtn.disabled = true;
      commentFeedback.textContent = '';
      try {
        const result = await messengerRequest('likes', { postId: post.id, author: currentLogin() });
        updatePostInState(result.post);
        renderAll();
      } catch (failure) {
        commentFeedback.textContent = failure instanceof TypeError
          ? 'Сервер недоступен. Попробуй ещё раз.'
          : failure.message;
      } finally {
        likeBtn.disabled = false;
      }
    });

    commentForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (!currentLogin()) {
        openWorkspace('messenger');
        return;
      }
      const text = commentInput.value.trim();
      if (!text) {
        commentFeedback.textContent = 'Напиши текст комментария перед отправкой.';
        commentInput.focus();
        return;
      }
      if (commentSubmit.disabled) return;
      commentSubmit.disabled = true;
      commentFeedback.textContent = '';
      try {
        const result = await messengerRequest('comments', {
          postId: post.id,
          author: currentLogin(),
          text,
        });
        commentInput.value = '';
        updatePostInState(result.post);
        renderAll();
      } catch (failure) {
        commentFeedback.textContent = failure instanceof TypeError
          ? 'Сервер недоступен. Попробуй ещё раз.'
          : failure.message;
      } finally {
        commentSubmit.disabled = false;
      }
    });

    return card;
  }

  function buildCommentNode(comment) {
    const row = document.createElement('div');
    row.className = 'fb-comment';

    const avatar = document.createElement('span');
    avatar.className = 'fb-avatar fb-avatar--sm';
    paintAvatar(avatar, comment.author);

    const bubble = document.createElement('div');
    bubble.className = 'fb-comment-bubble';

    const top = document.createElement('div');
    top.className = 'fb-comment-top';
    const author = document.createElement('strong');
    author.className = 'fb-comment-author';
    author.textContent = displayName(comment.author);
    const time = document.createElement('span');
    time.className = 'fb-comment-time';
    time.textContent = formatDate(comment.createdAt);
    top.append(author, time);

    const text = document.createElement('p');
    text.className = 'fb-comment-text';
    text.textContent = comment.text;

    bubble.append(top, text);
    row.append(avatar, bubble);
    return row;
  }

  function renderFeedList() {
    updateStreamHeading();
    const posts = filteredPosts();
    els.feedList.replaceChildren();

    if (!posts.length) {
      const empty = document.createElement('div');
      empty.className = 'fb-card fb-empty';
      const title = document.createElement('h3');
      title.className = 'step-title';
      title.textContent = state.view === 'profile'
        ? 'У тебя пока нет публикаций'
        : 'Здесь пока нет записей';
      const sub = document.createElement('p');
      sub.className = 'step-text';
      sub.textContent = state.view === 'profile'
        ? 'Выбери свою 3D-игру в форме выше и выложи первый пост для ребят!'
        : 'Стань первым, кто поделится своей 3D-игрой в этом разделе.';
      empty.append(title, sub);
      els.feedList.appendChild(empty);
      return;
    }

    for (const post of posts) {
      els.feedList.appendChild(buildPostCard(post));
    }
  }

  function renderRightSidebar() {
    els.popularList.replaceChildren();
    const gamePosts = state.posts
      .filter(post => Boolean(post.game))
      .sort((a, b) => (b.likes.length - a.likes.length) || (b.createdAt - a.createdAt))
      .slice(0, 4);

    if (!gamePosts.length) {
      const note = document.createElement('p');
      note.className = 'fb-side-empty';
      note.textContent = 'Когда ребята выложат 3D-игры, они появятся здесь.';
      els.popularList.appendChild(note);
    } else {
      for (const post of gamePosts) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fb-side-item';
        btn.dataset.popularPost = post.id;

        const badge = document.createElement('span');
        badge.className = 'fb-mini-cover';
        badge.dataset.theme = post.game.theme;
        badge.textContent = '3D';
        showGameCover(badge, post.game);

        const meta = document.createElement('span');
        meta.className = 'fb-side-meta';
        const title = document.createElement('strong');
        title.textContent = post.game.title;
        const sub = document.createElement('span');
        sub.textContent = `${displayName(post.author)} · ♥ ${post.likes.length}`;
        meta.append(title, sub);

        btn.append(badge, meta);
        btn.addEventListener('click', () => launchPostGame(post));
        els.popularList.appendChild(btn);
      }
    }

    els.authorsList.replaceChildren();
    const statsByAuthor = new Map();
    for (const post of state.posts) {
      const current = statsByAuthor.get(post.author) || { author: post.author, posts: 0, games: 0, likes: 0 };
      current.posts += 1;
      if (post.game) current.games += 1;
      current.likes += post.likes.length;
      statsByAuthor.set(post.author, current);
    }
    const login = currentLogin();
    if (login && !statsByAuthor.has(login)) {
      statsByAuthor.set(login, { author: login, posts: 0, games: 0, likes: 0 });
    }
    const authors = [...statsByAuthor.values()]
      .sort((a, b) => (b.likes - a.likes) || (b.posts - a.posts))
      .slice(0, 5);

    for (const item of authors) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fb-side-item';
      const avatar = document.createElement('span');
      avatar.className = 'fb-avatar fb-avatar--sm';
      paintAvatar(avatar, item.author);

      const meta = document.createElement('span');
      meta.className = 'fb-side-meta';
      const name = document.createElement('strong');
      name.textContent = displayName(item.author) + (item.author === login ? ' (ты)' : '');
      const sub = document.createElement('span');
      sub.textContent = `Игр: ${item.games} · ♥ ${item.likes}`;
      meta.append(name, sub);

      btn.append(avatar, meta);
      btn.addEventListener('click', () => {
        if (item.author === currentLogin()) showView('profile');
        else {
          state.authorFilter = item.author;
          renderAll();
        }
      });
      els.authorsList.appendChild(btn);
    }
  }

  function renderAll() {
    syncLeftIdentity();
    syncNavState();
    syncGamePicker();
    renderProfileSection();
    renderFeedList();
    renderRightSidebar();
  }

  async function refresh() {
    syncLeftIdentity();
    syncGamePicker();
    if (state.loading) return;
    state.loading = true;
    try {
      const [data, catalog] = await Promise.all([
        messengerRequest(''),
        location.protocol === 'file:' ? Promise.resolve([]) : gameApi('games').catch(() => []),
        location.protocol === 'file:' ? null : import('./heroes.mjs').then(({heroNames}) => Object.assign(HERO_LABELS, heroNames)).catch(error => console.warn('Имена героев недоступны', error)),
      ]);
      state.posts = Array.isArray(data.posts) ? data.posts : [];
      state.profiles = Object.assign(Object.create(null), data.profiles);
      state.catalogGames = Array.isArray(catalog) ? catalog : [];
      els.composerFeedback.textContent = '';
    } catch (failure) {
      els.composerFeedback.textContent = failure instanceof TypeError
        ? 'Лента сейчас недоступна. Проверь запуск сервера Игролаба.'
        : failure.message;
    } finally {
      state.loading = false;
      renderAll();
    }
  }

  function showView(view) {
    state.view = view;
    state.authorFilter = null;
    avatarPreparation = null;
    els.profileForm.hidden = true;
    els.profileFeedback.textContent = '';
    renderAll();
  }

  async function shareDraft(draftId) {
    closeGameModal();
    openWorkspace('messenger');
    state.view = 'feed';
    state.authorFilter = null;
    await refresh();
    const key = 'draft:' + draftId;
    if (state.attachableGames.has(key)) {
      syncGamePicker(key);
      const entry = state.attachableGames.get(key);
      els.composerFeedback.textContent = `Игра «${entry.game.title}» прикреплена. Напиши пару слов или сразу нажми «Опубликовать»!`;
      els.postInput.focus();
    }
  }

  function renderAvatarChoice() {
    const url = avatarImage === undefined ? avatarUrl(profileFor(currentLogin()).avatarId) : avatarImage;
    els.avatarPreview.hidden = !url;
    if (url) els.avatarPreview.src = url;
    else els.avatarPreview.removeAttribute('src');
    for (const btn of els.avatarChoices) {
      const on = !url && btn.dataset.avatarChoice === chosenAvatar;
      btn.classList.toggle('is-selected', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  async function prepareAvatar(file) {
    if (file.size > 8 * 1024 * 1024) throw new Error('Выбери картинку размером до 8 МБ.');
    const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const png = [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => header[index] === value);
    const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
    if (!png && !jpeg) throw new Error('Выбери картинку в формате PNG, JPEG или JPG.');

    let bitmap;
    try { bitmap = await createImageBitmap(file); }
    catch { throw new Error('Не удалось открыть картинку. Выбери другой файл.'); }
    try {
      const { width, height } = bitmap;
      if (width > 8192 || height > 8192 || width * height > 32_000_000) {
        throw new Error('Картинка слишком большая. Выбери файл с меньшим разрешением.');
      }
      const side = Math.min(width, height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const context = canvas.getContext('2d');
      context.fillStyle = '#fffaf0';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, (width - side) / 2, (height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.84);
    } finally {
      bitmap.close();
    }
  }

  // Навигация и обработчики событий
  els.miniProfileBtn.addEventListener('click', () => showView('profile'));
  for (const button of els.navButtons) {
    button.addEventListener('click', () => showView(button.dataset.fbNav));
  }
  els.goMyGamesBtn.addEventListener('click', () => openWorkspace('cabinet', 'my-games'));
  els.goCreateGameBtn.addEventListener('click', () => openWorkspace('cabinet', 'create'));
  els.resetFilterBtn.addEventListener('click', () => {
    state.authorFilter = null;
    renderAll();
  });

  els.gamePicker.addEventListener('change', () => {
    state.selectedGameKey = els.gamePicker.value;
    renderAttachedPreview();
  });
  els.detachGameBtn.addEventListener('click', () => {
    syncGamePicker('');
  });

  els.composerForm.addEventListener('submit', async event => {
    event.preventDefault();
    const author = currentLogin();
    if (!author) {
      openWorkspace('messenger');
      return;
    }
    const text = els.postInput.value.trim();
    const selectedEntry = state.attachableGames.get(state.selectedGameKey);
    const attached = selectedEntry?.game || null;
    if (!text && !attached) {
      els.composerFeedback.textContent = 'Напиши сообщение или выбери свою 3D-игру для публикации.';
      els.postInput.focus();
      return;
    }
    if (els.publishBtn.disabled) return;
    els.publishBtn.disabled = true;
    els.composerFeedback.textContent = 'Публикуем запись в ленте…';
    try {
      const result = await messengerRequest('posts', {
        author,
        text,
        game: attached,
        ...(selectedEntry?.remixOf ? { remixOf: selectedEntry.remixOf } : {}),
      });
      if (result.profile) state.profiles[author] = result.profile;
      updatePostInState(result.post);
      els.postInput.value = '';
      syncGamePicker('');
      state.authorFilter = null;
      renderAll();
      els.composerFeedback.textContent = attached
        ? 'Игра опубликована в ленте! Другие ребята уже могут играть, ставить лайки и комментировать.'
        : 'Запись опубликована в ленте.';
    } catch (failure) {
      els.composerFeedback.textContent = failure instanceof TypeError
        ? 'Сервер недоступен. Попробуй ещё раз.'
        : failure.message;
    } finally {
      els.publishBtn.disabled = false;
    }
  });

  for (const btn of els.avatarChoices) {
    btn.addEventListener('click', () => {
      avatarPreparation = null;
      avatarImage = null;
      chosenAvatar = btn.dataset.avatarChoice;
      els.avatarFile.value = '';
      els.profileFeedback.textContent = '';
      renderAvatarChoice();
    });
  }

  els.avatarFile.addEventListener('change', async () => {
    const file = els.avatarFile.files[0];
    if (!file || els.saveProfile.disabled) return;
    const preparation = prepareAvatar(file);
    avatarPreparation = preparation;
    els.profileFeedback.textContent = 'Готовим картинку…';
    try {
      const image = await preparation;
      if (avatarPreparation !== preparation) return;
      avatarImage = image;
      renderAvatarChoice();
      els.profileFeedback.textContent = 'Картинка готова. Нажми «Сохранить».';
    } catch (failure) {
      if (avatarPreparation !== preparation) return;
      els.avatarFile.value = '';
      els.profileFeedback.textContent = failure.message;
    } finally {
      if (avatarPreparation === preparation) avatarPreparation = null;
    }
  });

  els.toggleEditProfile.addEventListener('click', () => {
    const opening = els.profileForm.hidden;
    els.profileForm.hidden = !opening;
    els.profileFeedback.textContent = '';
    avatarPreparation = null;
    if (opening) {
      const profile = profileFor(currentLogin());
      chosenAvatar = profile.avatar || 'fox';
      avatarImage = undefined;
      els.avatarFile.value = '';
      renderAvatarChoice();
      els.nicknameInput.value = displayName(currentLogin());
      els.bioInput.value = profile.bio || '';
      els.nicknameInput.focus();
    }
  });

  els.cancelProfileEdit.addEventListener('click', () => {
    avatarPreparation = null;
    els.profileForm.hidden = true;
    els.profileFeedback.textContent = '';
  });

  els.profileForm.addEventListener('submit', async event => {
    event.preventDefault();
    const author = currentLogin();
    if (!author) return;
    const submitBtn = els.saveProfile;
    if (submitBtn.disabled) return;
    if (avatarPreparation) {
      els.profileFeedback.textContent = 'Подожди, пока картинка будет готова.';
      return;
    }
    submitBtn.disabled = true;
    els.profileFeedback.textContent = 'Сохраняем профиль…';
    try {
      const result = await messengerRequest('profile', {
        author,
        nickname: els.nicknameInput.value.trim(),
        avatar: chosenAvatar,
        avatarImage,
        bio: els.bioInput.value.trim(),
      });
      state.profiles[author] = result.profile;
      els.profileForm.hidden = true;
      els.profileFeedback.textContent = '';
      renderAll();
    } catch (failure) {
      els.profileFeedback.textContent = failure instanceof TypeError
        ? 'Сервер недоступен. Попробуй ещё раз.'
        : failure.message;
    } finally {
      submitBtn.disabled = false;
    }
  });

  els.logoutBtn.addEventListener('click', async () => {
    els.logoutBtn.disabled = true;
    els.logoutFeedback.hidden = true;
    try {
      await signOut();
      avatarPreparation = null;
      state.view = 'feed';
      state.authorFilter = null;
      goToScreen('landing');
    } catch (failure) {
      els.logoutFeedback.textContent = failure instanceof TypeError
        ? 'Сервер недоступен. Попробуй ещё раз.'
        : failure.message;
      els.logoutFeedback.hidden = false;
    } finally {
      els.logoutBtn.disabled = false;
    }
  });

  return { refresh, shareDraft, showView, displayName };
}
