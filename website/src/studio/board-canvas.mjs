// SPDX-License-Identifier: Apache-2.0
import { $, escape as h } from './ui.mjs';
import { types, ports, byId, endpoint, resolve, compatible, wire, nodeWidth, nodeHeight } from './board.mjs';

const glyphs = {
  source: 'M3 5h18v12H9l-5 4v-4H3z M7 9h10M7 13h6',
  model: 'M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3Z M19 2v6 M16 5h6',
  track: 'M3 19V5M3 19h18M6 14l4-5 4 3 6-7',
  check: 'M5 4v5q0 3 4 3h7M12 8l4 4-4 4M5 9v11M2 17l3 3 3-3',
  store: 'M3 6a9 3 0 1 0 18 0a9 3 0 1 0 -18 0M3 6v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0',
  output: 'M10 4H4v16h16v-6 M10 14L21 3M13 3h8v8',
  fit: 'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',
  layout: 'M3 9h6v6H3z M15 3h6v6h-6z M15 15h6v6h-6z M9 12h3M15 6h-3v12h3',
  flow: 'M2 4h7v7H2z M15 13h7v7h-7z M9 7h3a3 3 0 0 1 3 3v3 M5 11v6h10',
};
export const icon = (k) => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + glyphs[k] + '"/></svg>';
export const category = (type) => types[type][2];
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const zoomLimit = (z) => clamp(z, 0.18, 2);
function socket(g, n, side, p, i) {
  const out = side === 'out',
    path = endpoint(n.id, p.key);
  const on = out ? g.nodes.some((t) => Object.values(t.links).includes(path)) : n.links[p.key];
  const title = n.label + ' · ' + p.title + (out ? ' output' : ' input') + ' · ' + p.kind;
  return (
    '<button class="pin ' +
    side +
    ' ' +
    p.kind +
    (on ? ' used' : '') +
    '" data-side="' +
    side +
    '" data-key="' +
    p.key +
    '" data-id="' +
    n.id +
    '" style="top:' +
    (47 + i * 26) +
    'px" title="' +
    h(title) +
    '" aria-label="' +
    h(title) +
    '"><i></i><span>' +
    h(p.title) +
    '</span></button>'
  );
}
function card(g, n, state) {
  const { ins, outs } = ports(n, g),
    title = types[n.type][0],
    error = state.issues.find((i) => i.id === n.id);
  const description =
    state.results?.traces?.[n.id] ??
    (n.label === title
      ? ({
          history: 'Last ' + n.last,
          lore: 'Up to ' + n.count,
          card: 'Scene data',
          ask: '1 call',
          number: n.min + '–' + n.max,
          once: 'Last ' + n.capacity,
        }[n.type] ?? category(n.type))
      : title);
  return (
    '<article class="graph-node cat-' +
    category(n.type) +
    (state.selected === n.id ? ' chosen' : '') +
    '" data-card="' +
    n.id +
    '" style="width:' +
    nodeWidth +
    'px;height:' +
    nodeHeight(n) +
    'px;left:' +
    n.x +
    'px;top:' +
    n.y +
    'px">' +
    '<button type="button" class="node-head" title="' +
    h(error?.text || n.label) +
    '" aria-label="Edit ' +
    h(n.label) +
    '">' +
    icon(category(n.type)) +
    '<span><b>' +
    h(n.label) +
    '</b><em>' +
    h(description) +
    '</em></span>' +
    (error ? '<strong>!</strong>' : '') +
    '</button>' +
    ins.map((p, i) => socket(g, n, 'in', p, i)).join('') +
    outs.map((p, i) => socket(g, n, 'out', p, i)).join('') +
    '</article>'
  );
}
function point(n, side, key) {
  const out = side === 'out',
    index = ports(n)[out ? 'outs' : 'ins'].findIndex((p) => p.key === key);
  return [n.x + (out ? nodeWidth : 0), n.y + 60 + index * 26];
}
function curve([x, y], [a, b], bend) {
  const r = Math.max(37, Math.min(180, (a - x) * 0.47));
  if (Math.abs(x - a - nodeWidth) < 4 && Math.abs(y - b) > 75) {
    // Stay outside the two cards while routing through the space between them.
    const gap = bend ?? (y + b) / 2;
    const r = y < b ? 1 : -1;
    return (
      'M' +
      x +
      ' ' +
      y +
      ' q30 0 30 ' +
      20 * r +
      ' V' +
      (gap - 14 * r) +
      ' q0 ' +
      14 * r +
      ' -14 ' +
      14 * r +
      ' H' +
      (a - 16) +
      ' q-14 0 -14 ' +
      14 * r +
      ' V' +
      (b - 20 * r) +
      ' q0 ' +
      20 * r +
      ' 30 ' +
      20 * r
    );
  }
  if (a > x + 15)
    return 'M' + x + ' ' + y + ' C' + (x + r) + ' ' + y + ' ' + (a - r) + ' ' + b + ' ' + a + ' ' + b;
  const mid = (y + b) / 2 + (Math.abs(y - b) < 90 ? 94 : 0);
  return (
    'M' +
    x +
    ' ' +
    y +
    ' C' +
    (x + 90) +
    ' ' +
    y +
    ' ' +
    (x + 45) +
    ' ' +
    mid +
    ' ' +
    (x + a) / 2 +
    ' ' +
    mid +
    ' S' +
    (a - 90) +
    ' ' +
    b +
    ' ' +
    a +
    ' ' +
    b
  );
}
// Long wires travel between cards instead of disappearing under a column.
function route(g, start, end, source, target, slot) {
  const [x, y] = start,
    [a, b] = end;
  const obstacles = g.nodes.filter((n) => n.x > x && n.x + nodeWidth < a);
  if (!obstacles.length) return curve(start, end, y < b ? target.y - 24 : source.y - 24);
  const lanes = obstacles
    .flatMap((n) => [n.y - 16, n.y + nodeHeight(n) + 16])
    .filter((v) => obstacles.every((n) => v < n.y - 10 || v > n.y + nodeHeight(n) + 10));
  const mid = (y + b) / 2;
  const lane = lanes.sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid))[0];
  if (lane === undefined) return curve(start, end);
  const offset = (slot % 3) * 7;
  const gap = lane + offset * (obstacles.some((n) => n.y - 16 === lane) ? -1 : 1);
  const first = x + 17 + offset,
    last = a - 17 - offset;
  return (
    'M' +
    x +
    ' ' +
    y +
    ' C' +
    (first + 12) +
    ' ' +
    y +
    ' ' +
    (first - 12) +
    ' ' +
    gap +
    ' ' +
    (first + 12) +
    ' ' +
    gap +
    ' H' +
    (last - 12) +
    ' C' +
    (last + 12) +
    ' ' +
    gap +
    ' ' +
    (last - 12) +
    ' ' +
    b +
    ' ' +
    a +
    ' ' +
    b
  );
}
function paths(g, state) {
  const lines = [];
  for (const n of g.nodes)
    for (const [key, from] of Object.entries(n.links)) {
      const src = resolve(g, from);
      if (!src) continue;
      const start = point(src.node, 'out', src.port.key),
        end = point(n, 'in', key);
      const selected = [n.id, src.node.id].includes(state.selected);
      lines.push(
        '<path data-from="' +
          h(from) +
          '" data-to="' +
          h(endpoint(n.id, key)) +
          '" class="cat-' +
          category(src.node.type) +
          (selected ? ' lit' : '') +
          '" d="' +
          route(
            g,
            start,
            end,
            src.node,
            n,
            ports(n).ins.findIndex((p) => p.key === key),
          ) +
          '"/>',
      );
    }
  return lines.join('');
}
export function fit(g, state) {
  const view = $('flow-view');
  if (!view) return;
  const left = Math.min(...g.nodes.map((n) => n.x)),
    top = Math.min(...g.nodes.map((n) => n.y));
  const w = Math.max(...g.nodes.map((n) => n.x + nodeWidth)) - left,
    height = Math.max(...g.nodes.map((n) => n.y + nodeHeight(n))) - top;
  const zoom = g.nodes.length
    ? zoomLimit(Math.min(1.12, (view.clientWidth - 64) / w, (view.clientHeight - 98) / height))
    : 1;
  state.zoom = zoom;
  state.x = g.nodes.length ? (view.clientWidth - w * zoom) / 2 - left * zoom : 0;
  state.y = g.nodes.length ? (view.clientHeight - height * zoom - 26) / 2 - top * zoom : 0;
  transform(state);
}
function transform(state) {
  const { x, y, zoom } = state;
  $('flow-world').style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + zoom + ')';
  $('flow-view').style.backgroundPosition = x + 'px ' + y + 'px';
  $('flow-view').style.backgroundSize = Math.max(0.55, zoom) * 19 + 'px ' + Math.max(0.55, zoom) * 19 + 'px';
  $('flow-scale').textContent = Math.round(zoom * 100) + '%';
}
export function zoomAt(s, factor, x, y) {
  const v = $('flow-view'),
    z = zoomLimit(s.zoom * factor);
  x ??= v.clientWidth / 2;
  y ??= v.clientHeight / 2;
  s.x = x - ((x - s.x) * z) / s.zoom;
  s.y = y - ((y - s.y) * z) / s.zoom;
  s.zoom = z;
  transform(s);
}
export function centerOn(s, n) {
  const v = $('flow-view');
  s.zoom = clamp(s.zoom, 0.85, 1.3);
  s.x = v.clientWidth / 2 - (n.x + nodeWidth / 2) * s.zoom;
  s.y = v.clientHeight / 2 - (n.y + nodeHeight(n) / 2) * s.zoom;
  transform(s);
}
export function paint(g, s) {
  const world = $('flow-world');
  world.classList.remove('tracing');
  world.innerHTML =
    '<svg class="flow-wires" aria-hidden="true"><g id="flow-lines">' +
    paths(g, s) +
    '</g><path id="flow-drag"/></svg>' +
    g.nodes.map((n) => card(g, n, s)).join('');
  if (s.zoom) transform(s);
  else fit(g, s);
}
function pair(g, a, b) {
  if (!a || !b || a.side === b.side) return;
  const [src, dest] = a.side === 'out' ? [a, b] : [b, a],
    from = endpoint(src.id, src.key);
  if (compatible(g, from, byId(g, dest.id), dest.key)) return [from, dest.id, dest.key];
}
export function interact({ g, s, draw, edit, select, remove, add }) {
  const view = $('flow-view'),
    world = $('flow-world');
  let gesture;
  // Follow one signal even when a socket fans out to several destinations.
  function traceSocket(pin) {
    const path = pin && endpoint(pin.id, pin.key);
    const related = new Set();
    for (const line of world.querySelectorAll('#flow-lines path')) {
      const hit = !!pin && path === (pin.side === 'out' ? line.dataset.from : line.dataset.to);
      line.classList.toggle('traced', hit);
      if (hit) {
        related.add(line.dataset.from);
        related.add(line.dataset.to);
      }
    }
    world.classList.toggle('tracing', related.size > 0);
    for (const socket of world.querySelectorAll('.pin')) {
      socket.classList.toggle('traced', related.has(endpoint(socket.dataset.id, socket.dataset.key)));
    }
  }
  world.onpointerover = world.onfocusin = (e) => {
    if (!gesture && !s.pin) traceSocket(e.target.closest('.pin')?.dataset);
  };
  world.onpointerleave = world.onfocusout = () => traceSocket(null);
  function location(e) {
    const r = view.getBoundingClientRect();
    return [(e.clientX - r.left - s.x) / s.zoom, (e.clientY - r.top - s.y) / s.zoom];
  }
  function pending(pin) {
    s.pin = pin;
    traceSocket(null);
    for (const el of world.querySelectorAll('.pin')) {
      el.classList.toggle('possible', !!pair(g, pin, el.dataset));
      el.classList.toggle(
        'armed',
        !!pin && pin.id === el.dataset.id && pin.side === el.dataset.side && pin.key === el.dataset.key,
      );
    }
    $('flow-hint').textContent = pin
      ? 'Choose a highlighted socket · Esc to cancel'
      : 'Drag cards or connect matching dots';
    $('flow-drag').removeAttribute('d');
  }
  function connect(a, b) {
    const route = pair(g, a, b);
    if (route) {
      pending(null);
      s.selected = route[1];
      s.tab = 'Card';
      edit(() => wire(g, ...route));
    } else if (a.side === b?.side && a.id === b.id && a.key === b.key) pending(null);
    else if (b) {
      pending(a);
      $('flow-hint').textContent = 'These sockets do not match or would create a loop.';
    } else pending(a);
  }
  function choose(pin) {
    if (s.pin) connect(s.pin, pin);
    else pending(pin);
  }
  view.onwheel = (e) => {
    e.preventDefault();
    const r = view.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey || (!e.deltaX && !e.shiftKey))
      zoomAt(s, Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    else {
      s.x -= e.shiftKey ? e.deltaY : e.deltaX;
      s.y -= e.shiftKey ? 0 : e.deltaY;
      transform(s);
    }
  };
  view.onpointerdown = (e) => {
    if (gesture || e.button !== 0 || e.target.closest('.board-welcome,.view-tools')) return;
    const pin = e.target.closest('.pin')?.dataset,
      elem = e.target.closest('.graph-node'),
      n = elem ? byId(g, elem.dataset.card) : null;
    gesture = {
      pin,
      n,
      elem,
      previous: s.pin,
      start: [e.clientX, e.clientY],
      x: n ? n.x : s.x,
      y: n ? n.y : s.y,
      pointer: e.pointerId,
    };
    if (!pin) pending(null);
    else if (!s.pin) pending(pin);
    view.focus({ preventScroll: true });
    view.setPointerCapture(e.pointerId);
  };
  view.onpointermove = (e) => {
    if (!gesture || gesture.pointer !== e.pointerId) return;
    const { start, x, y, n, pin, elem } = gesture,
      dx = e.clientX - start[0],
      dy = e.clientY - start[1];
    if (!gesture.moved && Math.hypot(dx, dy) < 4) return;
    gesture.moved = true;
    if (pin) {
      const head = point(n, pin.side, pin.key),
        tail = location(e);
      $('flow-drag').setAttribute('d', pin.side === 'out' ? curve(head, tail) : curve(tail, head));
    } else if (n) {
      const moved = { ...n, x: Math.round(x + dx / s.zoom), y: Math.round(y + dy / s.zoom) };
      gesture.next = moved;
      elem.style.left = moved.x + 'px';
      elem.style.top = moved.y + 'px';
      $('flow-lines').innerHTML = paths({ ...g, nodes: g.nodes.map((v) => (v === n ? moved : v)) }, s);
    } else {
      s.x = x + dx;
      s.y = y + dy;
      transform(s);
    }
  };
  view.onpointerup = (e) => {
    if (!gesture || gesture.pointer !== e.pointerId) return;
    const { pin, n, moved, next, previous } = gesture;
    gesture = null;
    if (pin) {
      if (moved) connect(pin, document.elementFromPoint(e.clientX, e.clientY)?.closest('.pin')?.dataset);
      else if (previous) choose(pin);
      return;
    }
    if (n && next) {
      s.selected = n.id;
      edit(() => Object.assign(n, { x: next.x, y: next.y }));
    } else if (n) select(n);
    else if (!moved && s.tab === 'Card') {
      s.selected = null;
      s.tab = 'Agent';
      draw();
    }
  };
  view.oncontextmenu = (e) => {
    const input = e.target.closest('.pin.in')?.dataset;
    if (!input || !byId(g, input.id).links[input.key]) return;
    e.preventDefault();
    edit(() => wire(g, '', input.id, input.key));
  };
  view.onpointercancel = () => {
    gesture = null;
    pending(null);
    draw();
  };
  view.onclick = (e) => {
    if (e.detail !== 0) return;
    const pin = e.target.closest('.pin'),
      item = e.target.closest('.graph-node');
    if (pin) choose(pin.dataset);
    else if (item) select(byId(g, item.dataset.card));
  };
  view.onkeydown = (e) => {
    if (e.key === 'Escape') pending(null);
    if (e.target !== view) return;
    if (['Delete', 'Backspace'].includes(e.key) && s.selected) {
      e.preventDefault();
      remove(byId(g, s.selected));
    }
    if (e.key === 'a') add();
    if (e.key === '0') fit(g, s);
    if (e.key === '+' || e.key === '-') zoomAt(s, e.key === '+' ? 1.2 : 1 / 1.2);
  };
}
