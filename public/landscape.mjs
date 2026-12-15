const game = document.querySelector('#gameModal, #game');
const menu = document.getElementById('gameMenu');
const dialog = game.querySelector('.modal-dialog');
const hint = document.createElement('span');
hint.className = 'rotate-hint';
hint.textContent = 'Поверни телефон горизонтально';
hint.hidden = true;
game.querySelector('#modalTitle, #title').after(hint);

let active = false;
let mobile = false;
const orientation = screen.orientation;
async function lockLandscape() {
  if (!active || !mobile) return;
  try {
    await orientation.lock('landscape');
    if (!active) orientation.unlock();
  } catch {
    // Some mobile browsers only allow physical rotation.
    hint.hidden = false;
  }
}

function update(visible = !game.hidden) {
  if (visible === active) return;
  active = visible;
  hint.hidden = true;
  if (active && dialog) dialog.scrollTop = 0;
  if (window.IgrolabOrientation) {
    window.IgrolabOrientation.game(active);
    return;
  }
  if (active) mobile = matchMedia('(pointer: coarse)').matches;
  if (!mobile) return;
  if (!active) {
    orientation?.unlock?.();
    if (!dialog && document.fullscreenElement === game) document.exitFullscreen().catch(() => {});
  } else if (orientation?.lock && document.fullscreenEnabled && navigator.userActivation?.isActive && !document.fullscreenElement) {
    // The fullscreenchange event below locks orientation after entry.
    game.requestFullscreen().catch(lockLandscape);
  } else {
    lockLandscape();
  }
}

document.addEventListener('fullscreenchange', () => {
  if (!mobile || !active) return;
  if (document.fullscreenElement === game) lockLandscape();
  else hint.hidden = false;
});
new MutationObserver(() => update()).observe(game, {attributes:true, attributeFilter:['hidden']});
window.addEventListener('pagehide', () => update(false));
window.addEventListener('pageshow', () => update());
update();

if (menu) {
  const horizontal=matchMedia('(orientation:landscape) and (pointer:coarse) and (max-height:600px)');
  horizontal.addEventListener('change',()=>{
    if(active&&horizontal.matches)dialog.scrollTo({top:0,behavior:'instant'});
  });
  menu.addEventListener('click', () => {
    dialog.scrollTop = dialog.scrollTop > 5 ? 0 : dialog.scrollHeight;
  });
  dialog.addEventListener('scroll', () => {
    const label = dialog.scrollTop > 5 ? 'К игре ↑' : 'Меню ↓';
    if (menu.textContent !== label) menu.textContent = label;
  });
}
