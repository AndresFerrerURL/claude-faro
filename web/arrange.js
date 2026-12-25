// Where each to-do list goes. The central uses it to move them and the page to show you beforehand how it would look, so both always agree.

/** The columns once `id` goes to a `side` of `by`: a column of its own on the "left" or "right", "above" or "below" it in the same column, or "swap". Null if it cannot be. It does not touch what it is given. */
export function arrange(columns, id, by, side, name = () => "new") {
  const now = columns.map(c => ({ ...c, lists: [...c.lists] })), holds = x => now.find(c => c.lists.some(l => l.id === x)), home = holds(id), column = holds(by);
  if (!home || !column) return null;
  const list = home.lists.find(l => l.id === id), target = column.lists.find(l => l.id === by), alone = home.lists.length === 1;
  if (side === "swap") return list === target ? null : now.map(c => ({ ...c, lists: c.lists.map(l => l === list ? target : l === target ? list : l) }));
  const beside = side === "left" || side === "right", after = side === "right" || side === "below" ? 1 : 0;
  if (beside ? home === column && alone : list === target || side !== "above" && side !== "below") return null;
  home.lists = home.lists.filter(l => l !== list);
  // A column that moves whole is still the same one, with its width.
  const rest = alone ? now.filter(c => c !== home) : now;
  if (beside) rest.splice(rest.indexOf(column) + after, 0, alone ? { ...home, lists: [list] } : { id: name(), lists: [list] });
  else column.lists.splice(column.lists.indexOf(target) + after, 0, list);
  return rest;
}
/** Shares out `total` by weight, with no one below `min`, as the browser does. */
export function share(weights, total, min) {
  const fixed = new Set();
  for (;;) {
    const room = total - fixed.size * min, sum = weights.reduce((n, w, i) => fixed.has(i) ? n : n + w, 0), short = weights.findIndex((w, i) => !fixed.has(i) && w / sum * room < min);
    if (short < 0) return weights.map((w, i) => fixed.has(i) ? min : w / sum * room);
    fixed.add(short);
  }
}
