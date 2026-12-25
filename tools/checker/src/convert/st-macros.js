// SPDX-License-Identifier: Apache-2.0
// SillyTavern macros -> MORS Logic.
//
// Follows SillyTavern's default macro engine (1.20.1; on by default since 1.17, still called "experimental" in its
// settings): nesting, scoped {{name}}…{{/name}}, {{if}}/{{else}}, flags such as {{#if}}, variable shorthands .var and
// $var with their operators, trimmed arguments. The older engine's forms ({{random:a,b}}, {{roll:1d6}}) are read too.
// Anything that has no MORS equivalent is kept as literal text inside {{#raw}} and reported.

// --- parsing ----------------------------------------------------------------------------------------------------

/**
 * Find the end of a {{ … }} starting at `i` (nested tags allowed, comments included: SillyTavern's default engine
 * reads `{{// a note about {{user}} }}` as one comment); returns the index after "}}" or -1.
 */
function tagEnd(src, i) {
  let depth = 0;
  for (let k = i; k < src.length - 1; k++) {
    if (src[k] === '{' && src[k + 1] === '{') { depth++; k++; continue; }
    if (src[k] === '}' && src[k + 1] === '}') {
      depth--;
      k++;
      if (depth === 0) return k + 1;
    }
  }
  return -1;
}

/** Split `s` on a separator at nesting depth 0. */
function splitTop(s, sep) {
  const out = [];
  let depth = 0;
  let last = 0;
  for (let k = 0; k < s.length; k++) {
    if (s.startsWith('{{', k)) { depth++; k++; continue; }
    if (s.startsWith('}}', k) && depth > 0) { depth--; k++; continue; }
    if (depth === 0 && s.startsWith(sep, k)) { out.push(s.slice(last, k)); last = k + sep.length; k += sep.length - 1; }
  }
  out.push(s.slice(last));
  return out;
}

const IDENT = /^[A-Za-z_][A-Za-z0-9_-]*/;
/** Most arguments a macro takes (its scoped text counts as the last one), for macros that can be scoped. */
const MAX_ARGS = { setvar: 2, addvar: 2, setglobalvar: 2, addglobalvar: 2, if: 2, trim: 1 };

/** Parse the inside of one tag. */
function parseTag(body, raw) {
  if (/^\s*[!?~#>]*\s*\/\//.test(body)) return { kind: 'comment', text: body.replace(/^\s*[!?~#>]*\s*\/\//, ''), raw };
  const close = body.match(/^\s*\/\s*([A-Za-z_][A-Za-z0-9_-]*)\s*$/);
  if (close) return { kind: 'close', name: close[1].toLowerCase(), raw };
  const m = body.match(/^\s*([!?~#>]*)\s*/);
  const flags = m[1];
  let rest = body.slice(m[0].length);
  const short = rest.match(/^([.$])([A-Za-z_][A-Za-z0-9_]*(?:-[A-Za-z0-9_]+)*)\s*(\+\+|--|\?\?=|\?\?|\|\|=|\|\||-=|==|!=|>=|>|<=|<|\+=|=)?\s*([\s\S]*)$/);
  if (short) {
    const [, sigil, varName, op, value] = short;
    const global = sigil === '$';
    if (!op && value.trim()) return { kind: 'text', text: raw };
    if (!op) return { kind: 'macro', name: global ? 'getglobalvar' : 'getvar', flags, args: [parse(varName)], raw, shorthand: true };
    // SillyTavern's variable shorthand: the value is the rest of the tag, trimmed, quotes included
    return { kind: 'macro', name: '#var', flags, args: [], raw, varName, op, global, value: parse(value.trim()) };
  }
  const id = rest.match(IDENT);
  if (!id) return { kind: 'text', text: raw };
  const name = id[0].toLowerCase();
  const written = id[0];
  rest = rest.slice(id[0].length);
  let args = [];
  let legacyColon = false;
  if (rest.startsWith('::')) args = splitTop(rest.slice(2), '::');
  else if (rest.startsWith(':')) { args = [rest.slice(1)]; legacyColon = true; }
  else if (/^\s/.test(rest) && rest.trim()) args = splitTop(rest.trimStart(), '::');
  else if (rest.trim()) return { kind: 'text', text: raw };
  // SillyTavern trims every argument ({{setvar::x::  a  }} sets "a")
  return { kind: 'macro', name, written, flags, args: args.map((a) => parse(a.trim())), raw, legacyColon };
}

/**
 * Parse SillyTavern prompt text into nodes:
 *   {type: 'text', text} | {type: 'comment', text, raw} | {type: 'macro', name, flags, args, content?, raw}
 * A macro followed later by {{/name}} at the same level is scoped: what lies between is its `content`.
 */
export function parse(src) {
  const tokens = [];
  let i = 0;
  let text = '';
  while (i < src.length) {
    const j = src.indexOf('{{', i);
    if (j < 0) { text += src.slice(i); break; }
    text += src.slice(i, j);
    const end = tagEnd(src, j);
    // An opening "{{" that is never closed (a typo such as "{{trim}") is text, as in SillyTavern; what follows it is
    // still read, so a macro after the typo keeps working.
    if (end < 0) { text += '{{'; i = j + 2; continue; }
    const raw = src.slice(j, end);
    const t = parseTag(raw.slice(2, -2), raw);
    if (t.kind === 'text') { text += raw; i = end; continue; }
    if (text) { tokens.push({ kind: 'text', text }); text = ''; }
    tokens.push(t);
    i = end;
  }
  if (text) tokens.push({ kind: 'text', text });

  // pair scoped macros with their closing tags. The scoped text is a macro's last argument, so a macro that already
  // has all its arguments ({{setvar::x::v}}, {{if cond::text}}) opens no scope, as in SillyTavern.
  const stack = [];
  const closeOf = new Map();
  const canScope = (t) => !(t.name in MAX_ARGS) || t.args.length < MAX_ARGS[t.name];
  tokens.forEach((t, k) => {
    if (t.kind === 'macro' && canScope(t)) stack.push(k);
    else if (t.kind === 'close') {
      for (let s = stack.length - 1; s >= 0; s--) {
        if (tokens[stack[s]].name === t.name) { closeOf.set(stack[s], k); stack.length = s; break; }
      }
    }
  });
  const build = (from, to) => {
    const nodes = [];
    for (let k = from; k < to; k++) {
      const t = tokens[k];
      if (t.kind === 'text') nodes.push({ type: 'text', text: t.text });
      else if (t.kind === 'comment') nodes.push({ type: 'comment', text: t.text, raw: t.raw });
      else if (t.kind === 'close') nodes.push({ type: 'text', text: t.raw });
      else if (closeOf.has(k)) {
        const c = closeOf.get(k);
        const content = build(k + 1, c);
        nodes.push({ type: 'macro', name: t.name, written: t.written, flags: t.flags, args: t.args, content, legacyColon: t.legacyColon,
          raw: t.raw + rawOf(content) + tokens[c].raw });
        k = c;
      } else {
        nodes.push({ type: 'macro', name: t.name, written: t.written, flags: t.flags, args: t.args, raw: t.raw, legacyColon: t.legacyColon,
          ...(t.name === '#var' ? { varName: t.varName, op: t.op, global: t.global, value: t.value } : {}) });
      }
    }
    return nodes;
  };
  return build(0, tokens.length);
}

export function rawOf(nodes) {
  return nodes.map((n) => (n.type === 'text' ? n.text : n.raw)).join('');
}

// --- variables ----------------------------------------------------------------------------------------------------

const WRITES = new Set(['setvar', 'deletevar', 'flushvar']);
const ACCUMULATES = new Set(['addvar', 'incvar', 'decvar']);
const READS = new Set(['getvar', 'hasvar', 'varexists']);

/** {{setvar::x}} or {{addvar::x}} without a value: SillyTavern leaves it as text. */
const needsValue = (n) => (n.name === 'setvar' || n.name === 'addvar') && !n.content && n.args.length < 2;
const isDynamic = (nameNodes) => (nameNodes ?? []).some((x) => x.type !== 'text');

/**
 * The variables a name built from other macros can stand for ("ft_{{getvar::turn}}"): the plain names in `names` that
 * fit its text parts. Returns [{name, values}] with the text each macro part must produce.
 */
export function dynamicCandidates(nameNodes, names) {
  const parts = nameNodes.filter((x) => x.type !== 'comment');
  const re = new RegExp(`^${parts.map((x) => (x.type === 'text' ? x.text.trim().replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') : '(.+?)')).join('')}$`);
  const out = [];
  for (const name of names) {
    const m = re.exec(name);
    if (m) out.push({ name, values: m.slice(1) });
  }
  return out;
}

/**
 * Walk nodes in evaluation order and report variable events: fn(name, 'read'|'write'|'acc', conditional).
 * `names` (optional) lists the plain variable names, for names built from other macros.
 */
export function variableEvents(nodes, fn, conditional = false, names = null) {
  for (const n of nodes) {
    if (n.type !== 'macro') continue;
    if (n.name === '#var') {
      // SillyTavern's shorthand: {{.x}}, {{.x == v}}, {{.x += v}}, {{.x++}}, {{.x ?? v}}, …
      const lazy = ['??', '||', '??=', '||='].includes(n.op);
      variableEvents(n.value ?? [], fn, conditional || lazy, names);
      if (!n.global) fn(n.varName, n.op === '=' ? 'write' : ['+=', '-=', '++', '--', '??=', '||='].includes(n.op) ? 'acc' : 'read', conditional);
      continue;
    }
    const argText = (k) => (n.args[k] ? rawOf(n.args[k]).trim() : '');
    if (n.name === 'if') {
      if (n.args[0]) {
        const cond = rawOf(n.args[0]).trim().replace(/^!\s*/, '');
        if (/^\.[A-Za-z_]/.test(cond)) fn(cond.slice(1), 'read', conditional);
        variableEvents(n.args[0], fn, conditional);
      }
      for (const a of n.args.slice(1)) variableEvents(a, fn, true);
      if (n.content) variableEvents(n.content, fn, true);
      continue;
    }
    // arguments are evaluated before the macro itself
    n.args.slice(1).forEach((a) => variableEvents(a, fn, conditional, names));
    if (n.content) variableEvents(n.content, fn, conditional, names);
    let kind = WRITES.has(n.name) ? 'write' : ACCUMULATES.has(n.name) ? 'acc' : READS.has(n.name) ? 'read' : null;
    if (needsValue(n)) kind = null;
    if (isDynamic(n.args[0])) {
      variableEvents(n.args[0], fn, conditional, names);
      // a built name may stand for any variable that fits it, so each one is touched conditionally
      if (kind && names) for (const c of dynamicCandidates(n.args[0], names)) fn(c.name, kind === 'write' ? 'acc' : kind, true);
      continue;
    }
    const name = argText(0);
    if (!name || !kind) continue;
    fn(name, kind, conditional);
  }
}

// --- translation --------------------------------------------------------------------------------------------------

const quote = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const escapeText = (s) => s.replace(/\{\{/g, "{{ '{{' }}");

class Unsupported extends Error {
  constructor(name) { super(name); this.macro = name; }
}

const VALUE = {
  char: () => 'char',
  user: () => 'user',
  description: () => 'card.description',
  chardescription: () => 'card.description',
  personality: () => 'card.personality',
  charpersonality: () => 'card.personality',
  scenario: () => 'card.scenario',
  charscenario: () => 'card.scenario',
  persona: () => 'persona.description',
  // the card's own prompts (Preset §7.3): SillyTavern's {{charPrompt}} and {{charInstruction}} (old name {{charJailbreak}})
  charprompt: () => 'card.system_prompt',
  charinstruction: () => 'card.post_history',
  charjailbreak: () => 'card.post_history',
  model: () => 'model.id',
  group: () => "(gen.group ? join(group.members, ', ') : char)",
  charifnotgroup: () => "(gen.group ? join(group.members, ', ') : char)",
  groupnotmuted: () => "(gen.group ? join(group.active, ', ') : char)",
  notchar: () => "(gen.group ? join(push(remove(group.members, gen.speaker), user), ', ') : user)",
  lastusermessage: () => 'history.last_user',
  lastcharmessage: () => 'history.last_assistant',
  lastchatmessage: () => 'history.last_assistant',
  isotime: () => 'time.time',
  isodate: () => 'time.date',
  weekday: () => 'time.weekday',
  time: () => 'time.time',
  date: () => 'time.date',
  lastgenerationtype: () => 'gen.type',
  maxcontext: () => 'model.context',
  maxcontexttokens: () => 'model.context',
  newline: () => "'\\n'",
  space: () => "' '",
  noop: () => "''",
};
/** Values whose text differs in format from SillyTavern's. */
const APPROXIMATE = new Set(['time', 'date', 'notchar']);
/** Values that read the card's own prompts. */
const CARD_PROMPTS = new Set(['charprompt', 'charinstruction', 'charjailbreak']);

/**
 * Translator for one SillyTavern text.
 * @param {object} ctx
 *   vars: Map(stName -> {scope: 'turn'|'chat', id}) ; globals: Map(stName -> id)
 *   key: string used for pick() keys ; mode: 'template' | 'transform'
 *   note(code, detail) ; picks: {n}
 */
export function translator(ctx) {
  const varRef = (rawName) => {
    const name = rawName.trim();
    const v = ctx.vars.get(name);
    if (!v) throw new Unsupported('getvar');
    if (ctx.mode === 'transform' && v.scope === 'turn') throw new Unsupported('getvar (turn variable in a regex replacement)');
    return `${v.scope}.${v.id}`;
  };
  /**
   * The variables a name stands for: [{cond, ref}]. A plain name gives one with cond null; a name built from other
   * macros gives one per variable it can name, with the condition under which it names it.
   */
  const refsOf = (nameNodes, what) => {
    const ns = nameNodes ?? [];
    if (!isDynamic(ns)) return [{ cond: null, ref: varRef(rawOf(ns)) }];
    const parts = ns.filter((x) => x.type !== 'comment' && !(x.type === 'text' && !x.text.trim()));
    const macroParts = parts.filter((x) => x.type !== 'text');
    const cands = dynamicCandidates(ns, [...ctx.vars.keys()]);
    if (!cands.length) throw new Unsupported(`${what} (a variable name built from other values, which nothing else names)`);
    ctx.note('dynamic_name', rawOf(ns).trim());
    return cands.map((c) => ({
      cond: macroParts.map((mp, k) => `text(${expr([mp])}) == ${quote(c.values[k])}`).join(' and '),
      ref: varRef(c.name),
    }));
  };
  const readRef = (nameNodes) => {
    const refs = refsOf(nameNodes, 'getvar');
    if (refs.length === 1 && refs[0].cond === null) return refs[0].ref;
    return `(${refs.map((r) => `${r.cond} ? ${r.ref} : `).join('')}'')`;
  };
  /** SillyTavern's Number(): '' is 0; anything else not numeric makes a comparison false (null in MORS). */
  const num = (e) => `number(default(${e}, 0))`;
  const globalRef = (rawName) => {
    const id = ctx.globals.get(rawName.trim());
    if (!id) throw new Unsupported('getglobalvar');
    return `global.${id}`;
  };
  const argText = (n, k) => (n.args[k] ? rawOf(n.args[k]) : '');
  const literalArg = (n, k) => {
    const a = n.args[k] ?? [];
    if (a.some((x) => x.type !== 'text')) return null;
    return rawOf(a);
  };

  /** Expression for a list of nodes (text and value macros), or throws Unsupported. */
  function expr(nodes) {
    const parts = [];
    for (const n of nodes) {
      if (n.type === 'text') { if (n.text) parts.push(quote(n.text)); continue; }
      if (n.type === 'comment') continue;
      if (n.type === 'macro' && n.name === 'if') { parts.push(ifExpr(n)); continue; }
      parts.push(valueExpr(n));
    }
    if (!parts.length) return "''";
    return parts.length === 1 ? parts[0] : `(${parts.join(' ~ ')})`;
  }

  function valueExpr(n) {
    if (n.content) throw new Unsupported(n.name);
    if (VALUE[n.name] && !n.args.length) {
      if (APPROXIMATE.has(n.name)) ctx.note('approximate_macro', `{{${n.name}}}`);
      if (CARD_PROMPTS.has(n.name)) ctx.note('card_prompts', `{{${n.written ?? n.name}}}`);
      return VALUE[n.name]();
    }
    switch (n.name) {
      case 'getvar': return readRef(n.args[0]);
      case '#var': return shorthandValue(n);
      case 'getglobalvar': return globalRef(argText(n, 0));
      case 'random': {
        if (ctx.mode === 'transform') throw new Unsupported('random');
        const items = n.legacyColon ? splitComma(argText(n, 0)).map((s) => quote(s)) : n.args.map((a) => expr(a));
        if (!items.length) throw new Unsupported('random');
        return `random(${items.join(', ')})`;
      }
      case 'pick': {
        if (ctx.mode === 'transform') throw new Unsupported('pick');
        const items = n.legacyColon ? splitComma(argText(n, 0)).map((s) => quote(s)) : n.args.map((a) => expr(a));
        if (!items.length) throw new Unsupported('pick');
        ctx.picks.n += 1;
        ctx.note('pick_key');
        return `pick([${items.join(', ')}], ${quote(`${ctx.key}.${ctx.picks.n}`)})`;
      }
      case 'roll': {
        if (ctx.mode === 'transform') throw new Unsupported('roll');
        const f = literalArg(n, 0);
        if (f === null) throw new Unsupported('roll');
        let formula = f.replace(/\s+/g, '').toLowerCase();
        if (/^\d+$/.test(formula)) formula = `1d${formula}`;
        if (formula.startsWith('d')) formula = `1${formula}`;
        if (!/^\d{1,3}d\d{1,4}([+-]\d+)?$/.test(formula)) throw new Unsupported('roll');
        return `roll(${quote(formula)})`;
      }
      default:
        throw new Unsupported(n.name);
    }
  }

  /** {{if}} as a value: cond ? then : else (SillyTavern trims the chosen branch unless the # flag is set). */
  function ifExpr(n) {
    let cond;
    let body;
    if (n.content) { cond = n.args[0] ?? []; body = n.content; } else if (n.args.length >= 2) { cond = n.args[0]; body = n.args.slice(1).flatMap((a, k) => (k ? [{ type: 'text', text: '::' }, ...a] : a)); } else throw new Unsupported('if');
    const [yes, no] = splitElse(body);
    const t = (ns) => (n.flags.includes('#') ? expr(ns) : `trim(${expr(ns)})`);
    return `(${condition(cond)} ? ${t(yes)} : ${no ? t(no) : "''"})`;
  }

  /** A shorthand that only reads: {{.x == v}}, {{.x ?? v}}, … (writes go through macro()). */
  function shorthandValue(n) {
    const x = n.global ? globalRef(n.varName) : varRef(n.varName);
    const v = () => expr(n.value ?? []);
    const numeric = (op) => {
      const lit = (n.value ?? []).every((y) => y.type === 'text') ? rawOf(n.value ?? []).trim() : null;
      const nv = lit !== null && lit !== '' && !isNaN(Number(lit)) ? String(Number(lit)) : num(v());
      return `${num(x)} ${op} ${nv}`;
    };
    switch (n.op) {
      case '==': return `text(${x}) == ${v()}`;
      case '!=': return `text(${x}) != ${v()}`;
      case '>': case '>=': case '<': case '<=': return numeric(n.op);
      case '??': ctx.note('var_exists', `{{${n.global ? '$' : '.'}${n.varName} ?? …}}`); return `(${x} != '' ? ${x} : ${v()})`;
      case '||': ctx.note('if_truthiness'); return `(${x} ? ${x} : ${v()})`;
      default: throw new Unsupported(`.${n.varName} ${n.op}`);
    }
  }

  /** MORS condition for SillyTavern's {{if}}: a macro name, .var, $var, or text with macros; "!" inverts. */
  function condition(nodes) {
    let ns = nodes.slice();
    let inverted = false;
    if (ns[0]?.type === 'text') {
      const t = ns[0].text.replace(/^\s+/, '');
      if (t.startsWith('!')) { inverted = true; ns[0] = { type: 'text', text: t.slice(1).trimStart() }; }
    }
    const lastText = ns.at(-1);
    if (lastText?.type === 'text') ns[ns.length - 1] = { type: 'text', text: lastText.text.replace(/\s+$/, '') };
    ns = ns.filter((x) => !(x.type === 'text' && x.text === ''));
    let e;
    if (ns.length === 1 && ns[0].type === 'text') {
      const t = ns[0].text;
      const sh = t.match(/^([.$])([A-Za-z_][A-Za-z0-9_-]*)$/);
      if (sh) e = sh[1] === '.' ? varRef(sh[2]) : globalRef(sh[2]);
      else if (VALUE[t.toLowerCase()]) e = VALUE[t.toLowerCase()]();
      else if (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(t)) throw new Unsupported(t);
      else {
        // SillyTavern compares nothing here: the text itself is the condition, so it is always true unless it is empty,
        // "false", "off" or "0". Keep that, and tell the author.
        ctx.note('constant_condition', t.length > 40 ? `${t.slice(0, 37)}…` : t);
        e = quote(t);
      }
    } else e = expr(ns);
    ctx.note('if_truthiness');
    return inverted ? `not ${/^[\w.]+$/.test(e) ? e : `(${e})`}` : e;
  }

  /** Template text for a list of nodes. */
  function template(nodes) {
    let out = '';
    for (const n of nodes) {
      if (n.type === 'text') { out += escapeText(n.text); continue; }
      if (n.type === 'comment') { out += `{{//${n.text.replace(/\}\}/g, '} }')}}}`; continue; }
      try {
        out += macro(n);
      } catch (e) {
        if (!(e instanceof Unsupported)) throw e;
        const shown = e.macro === n.name ? n.written ?? n.name : e.macro;
        ctx.note('unknown_macro', e.macro.startsWith('#') ? n.raw.slice(0, 40) : `{{${shown}}}`);
        out += n.raw.includes('{{/raw}}') ? escapeText(n.raw) : `{{#raw}}${n.raw}{{/raw}}`;
      }
    }
    return out;
  }

  /** Template text for a write: `body(target)` for each variable the name stands for, behind its condition. */
  function writeTo(nameNodes, what, body) {
    const refs = refsOf(nameNodes, what);
    if (refs.length === 1 && refs[0].cond === null) return body(refs[0].ref);
    return refs.map((r, k) => `{{${k ? '#elif' : '#if'} ${r.cond}}}${body(r.ref)}`).join('') + '{{/if}}';
  }
  const addTo = (target, v) => (/^'[+-]?\d+(\.\d+)?'$/.test(v)
    ? `{{#set ${target} = number(default(${target}, 0)) + ${v.slice(1, -1).replace(/^\+/, '')}}}`
    : `{{#set ${target} = (number(default(${target}, 0)) != null and number(${v}) != null) ? number(default(${target}, 0)) + number(${v}) : default(${target}, '') ~ ${v}}}`);

  function shorthandWrite(n) {
    if (n.global) throw new Unsupported(`$${n.varName} ${n.op}`);
    const name = [{ type: 'text', text: n.varName }];
    switch (n.op) {
      case '=':
        return writeTo(name, 'setvar', (t) => {
          try { return `{{#set ${t} = ${expr(n.value ?? [])}}}`; } catch (e) {
            if (!(e instanceof Unsupported)) throw e;
            return `{{#set ${t}}}${template(n.value ?? [])}{{/set}}`;
          }
        });
      case '+=': return writeTo(name, 'addvar', (t) => addTo(t, expr(n.value ?? [])));
      case '-=': {
        const lit = (n.value ?? []).every((y) => y.type === 'text') ? rawOf(n.value ?? []).trim() : null;
        const v = lit !== null && lit !== '' && !isNaN(Number(lit)) ? String(Number(lit)) : num(expr(n.value ?? []));
        return writeTo(name, 'addvar', (t) => `{{#set ${t} = ${num(t)} - ${v}}}`);
      }
      case '++': return writeTo(name, 'incvar', (t) => `{{#set ${t} = number(default(${t}, 0)) + 1}}{{ ${t} }}`);
      case '--': return writeTo(name, 'decvar', (t) => `{{#set ${t} = number(default(${t}, 0)) - 1}}{{ ${t} }}`);
      case '??=': ctx.note('var_exists', `{{.${n.varName} ??= …}}`); return writeTo(name, 'setvar', (t) => `{{#if ${t} == ''}}{{#set ${t} = ${expr(n.value ?? [])}}}{{/if}}{{ ${t} }}`);
      case '||=': ctx.note('if_truthiness'); return writeTo(name, 'setvar', (t) => `{{#if not ${t}}}{{#set ${t} = ${expr(n.value ?? [])}}}{{/if}}{{ ${t} }}`);
      default: return `{{ ${shorthandValue(n)} }}`;
    }
  }

  function macro(n) {
    if (ctx.mode === 'transform') {
      if (n.content || ['setvar', 'addvar', 'incvar', 'decvar', 'deletevar', 'flushvar', 'if', 'trim'].includes(n.name)) throw new Unsupported(n.name);
      if (n.name === 'match' && !n.args.length) return '{{match}}';
      return `{{ ${valueExpr(n)} }}`;
    }
    if (needsValue(n)) throw new Unsupported(`${n.written ?? n.name} (without a value)`);
    switch (n.name) {
      case '#var': return shorthandWrite(n);
      case 'if': {
        let cond;
        let body;
        if (n.content) { cond = n.args[0] ?? []; body = n.content; } else if (n.args.length >= 2) { cond = n.args[0]; body = n.args.slice(1).flatMap((a, k) => (k ? [{ type: 'text', text: '::' }, ...a] : a)); } else throw new Unsupported('if');
        const parts = splitElse(body);
        const c = condition(cond);
        // without the # flag SillyTavern trims the branch it chooses; ~ does the same in MORS
        const t = n.flags.includes('#') ? '' : '~';
        return `{{#if ${c}${t}}}${template(parts[0])}${parts[1] ? `{{${t}#else${t}}}${template(parts[1])}` : ''}{{${t}/if}}`;
      }
      case 'else': throw new Unsupported('else');
      case 'setvar':
        return writeTo(n.args[0], n.name, (target) => {
          if (n.content) {
            // {{#setvar}} keeps the spaces and line breaks at its ends, which a MORS {{#set}} block trims: write the
            // value as an expression when it can be one
            if (n.flags.includes('#')) {
              try { return `{{#set ${target} = ${expr(n.content)}}}`; } catch (e) { if (!(e instanceof Unsupported)) throw e; }
              ctx.note('whitespace');
            }
            return `{{#set ${target}}}${template(n.content)}{{/set}}`;
          }
          try {
            return `{{#set ${target} = ${expr(n.args[1] ?? [])}}}`;
          } catch (e) {
            if (!(e instanceof Unsupported)) throw e;
            return `{{#set ${target}}}${template(n.args[1] ?? [])}{{/set}}`;
          }
        });
      case 'addvar':
        return writeTo(n.args[0], n.name, (target) => addTo(target, expr(n.args[1] ?? [])));
      case 'incvar':
      case 'decvar':
        return writeTo(n.args[0], n.name, (target) => `{{#set ${target} = number(default(${target}, 0)) ${n.name === 'incvar' ? '+' : '-'} 1}}{{ ${target} }}`);
      case 'deletevar':
      case 'flushvar':
        return writeTo(n.args[0], n.name, (target) => `{{#set ${target} = null}}`);
      case 'trim':
        if (n.content) { ctx.note('whitespace'); return template(n.content); }
        return '{{~// trim ~}}';
      case 'newline': return '\n';
      case 'space': return ' ';
      case 'noop': return '';
      case 'char':
      case 'user':
        if (!n.args.length) return `{{${n.name}}}`; // the familiar name tokens stay as creators write them
        return `{{ ${valueExpr(n)} }}`;
      default:
        return `{{ ${valueExpr(n)} }}`;
    }
  }

  return { template, expr, condition };
}

function splitElse(nodes) {
  const k = nodes.findIndex((n) => n.type === 'macro' && n.name === 'else' && !n.args.length && !n.content);
  return k < 0 ? [nodes] : [nodes.slice(0, k), nodes.slice(k + 1)];
}

function splitComma(s) {
  return s.replace(/\\,/g, '\u0000').split(',').map((x) => x.replace(/\u0000/g, ',').trim());
}

/** Turn a name into a MORS id (^[a-z][a-z0-9_]{0,63}$), unique within `used`. */
export function toId(name, used, fallback = 'item') {
  let base = String(name ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!/^[a-z]/.test(base)) base = base ? `${fallback}_${base}` : fallback;
  base = base.slice(0, 56).replace(/_+$/, '');
  let id = base;
  for (let k = 2; used.has(id); k++) id = `${base}_${k}`;
  used.add(id);
  return id;
}
