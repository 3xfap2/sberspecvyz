import { destinations, hasBoat, itemLabels, makeLevel, obstacleLabels } from './public/level.mjs';

import { gateSlots } from './public/valley.mjs';

const anchors = [
  ['bridge', /мост/u],
  ['boat', /лодк|корабл/u],
  ['exit', /выход|портал|арк/u],
  ['center', /центр|середин/u],
  ['left', /слева|налево|влево|левую|левому/u],
  ['right', /справа|направо|вправо|правую|правому/u],
];
const locations = {
  bridge: 'к мосту', boat: 'к лодке', exit: 'к выходу', center: 'в центр', left: 'на левую сторону', right: 'на правую сторону',
};
const kinds = {
  egg: /яйц|яиц/u, key: /ключ/u, crystal: /кристалл/u, shell: /ракуш/u, candy: /конфет/u, star: /звезд/u,
  tree: /дерев|елк/u, rock: /кам(?:ень|еш|н)/u,
};
const objects = level => [...level.items, ...level.obstacles];
const isItem = id => id.startsWith('item-');
const samePosition = (first, second) => first.x === second.x && first.z === second.z;

export function parseObjectEdits(game, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const base = makeLevel(game);
  const original = new Map(objects(base).map(point => [point.objectId, point]));
  const positions = Object.entries(game.adventure ? gateSlots : destinations)
    .filter(([name]) => name !== 'boat' || hasBoat(game.theme, game.world))
    .flatMap(([, slots]) => slots);
  const edits = {};
  for (const [id, edit] of Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) {
    if (!original.has(id) || !edit || typeof edit !== 'object' || Array.isArray(edit)) return null;
    const fields = Object.keys(edit);
    if (edit.removed === true && fields.length === 1) {
      if (game.adventure) return null;
      edits[id] = { removed: true };
      continue;
    }
    if (!fields.length || fields.some(field => !['kind', 'x', 'z'].includes(field))) return null;
    const patch = {};
    if (Object.hasOwn(edit, 'kind')) {
      if (typeof edit.kind !== 'string' || !Object.hasOwn(isItem(id) ? itemLabels : obstacleLabels, edit.kind)) return null;
      patch.kind = edit.kind;
    }
    if (Object.hasOwn(edit, 'x') || Object.hasOwn(edit, 'z')) {
      if (!positions.some(([x, z]) => edit.x === x && edit.z === z)) return null;
      Object.assign(patch, { x: edit.x, z: edit.z });
    }
    edits[id] = patch;
  }
  const level = makeLevel({ ...game, objectEdits: edits });
  if (!level.items.length) return null;
  const active = objects(level);
  for (const point of active) {
    if (!Object.hasOwn(edits[point.objectId] ?? {}, 'x')) continue;
    const otherPoints = [level.start, level.exit, ...active.filter(other => other !== point)];
    if (otherPoints.some(other => Math.hypot(point.x - other.x, point.z - other.z) < (game.adventure ? .49 : 2.2))) return null;
  }
  return edits;
}

export function keepObjectEdits(game, current) {
  const { objectEdits: _, ...base } = game;
  if (!current?.objectEdits || current.theme !== game.theme) return base;
  const allEdits = parseObjectEdits(base, current.objectEdits);
  if (allEdits) return { ...base, objectEdits: allEdits };
  let edits = {};
  for (const [id, edit] of Object.entries(current.objectEdits)) {
    edits = parseObjectEdits(base, { ...edits, [id]: edit }) ?? edits;
  }
  return Object.keys(edits).length ? { ...base, objectEdits: edits } : base;
}

export function editGameObject(game, id, prompt) {
  const { objectEdits = {}, ...base } = game;
  const level = makeLevel(game);
  const target = objects(level).find(point => point.objectId === id);
  if (!target) throw new Error('Этот объект уже недоступен. Выбери другой в игре.');
  const command = prompt.toLowerCase().replaceAll('ё', 'е');
  const labels = isItem(id) ? itemLabels : obstacleLabels;
  const patch = objectEdits[id] ?? {};
  const apply = change => parseObjectEdits(base, { ...objectEdits, [id]: change });
  let edits;
  let summary;
  if (/убери|убрать|удали|удалить/u.test(command)) {
    if (game.adventure) throw new Error('Эта находка нужна хранителю. Замени её или перенеси к мосту.');
    edits = apply({ removed: true });
    if (!edits) throw new Error('В игре должен остаться хотя бы один предмет для сбора.');
    summary = 'Объект убран';
  } else if (/замени|заменить|поменяй|преврати|сделай/u.test(command)) {
    const replacement = command.match(/.*\s(?:на|в)\s+(.+)/u)?.[1] ?? command;
    const kind = Object.keys(labels).find(name => kinds[name].test(replacement));
    if (!kind) {
      const suggestions = Object.values(labels).map(label => label.toLowerCase()).join(', ');
      throw new Error(`Что поставить вместо объекта? Варианты: ${suggestions}.`);
    }
    if (kind === target.kind) throw new Error('Этот объект уже такого вида. Выбери другой.');
    edits = apply({ ...patch, kind });
    summary = `Новый объект — ${labels[kind].toLowerCase()}`;
  } else if (/перенес|перенос|перемест|передвин|подвин|спряч|полож|постав|перетащ/u.test(command)) {
    const matches = anchors.filter(([, pattern]) => pattern.test(command));
    if (matches.length !== 1) throw new Error('Куда переместить объект? Скажи, например, «Перенеси к выходу».');
    const [[name]] = matches;
    if (name === 'boat' && !hasBoat(game.theme, game.world)) throw new Error('Здесь нет лодки. Можно перенести к выходу, в центр, влево или вправо.');
    const places = game.adventure ? gateSlots : destinations;
    if (!places[name]) throw new Error(game.adventure ? 'Выбери мост, центр или выход.' : 'Здесь нет моста.');
    const slots = places[name].map(([x, z]) => ({ x, z }));
    if (slots.some(point => samePosition(point, target))) throw new Error('Объект уже там. Назови другое место.');
    for (const point of slots) {
      edits = apply({ ...patch, ...point });
      if (edits) break;
    }
    if (!edits) throw new Error('Там нет свободного места. Назови другое место.');
    summary = `Объект перемещён ${locations[name]}`;
  } else {
    throw new Error('Попробуй «Перенеси к выходу», «Замени на кристалл» или «Убери его».');
  }
  return { game: { ...base, objectEdits: edits }, summary };
}
