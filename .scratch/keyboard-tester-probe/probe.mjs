// Probe for keyboard-tester (src/components/interactive/KeyboardTester.astro).
// Static-source checks extract the exact readout labels and history constants
// from that component, then the keydown/clear state logic (lines 46-73) is
// simulated in Node. Event values (key, code, keyCode, modifier booleans) are
// the standard Chromium KeyboardEvent values for the keys used in the spec:
// 'a' -> key 'a', code 'KeyA', keyCode 65, all modifiers false; 'A' (Shift+A)
// -> key 'A', code 'KeyA', keyCode 65, shiftKey true.
// Live event values are asserted in the browser spec
// (tests/keyboard-tester-landing.spec.ts); this probe only replicates the
// component's own formatting/history logic and writes the fixture book.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const source = readFileSync(join(root, 'src/components/interactive/KeyboardTester.astro'), 'utf8');
const definition = readFileSync(join(root, 'src/tools/definitions/keyboard-tester/definition.ts'), 'utf8');
const workspace = readFileSync(join(root, 'src/tools/definitions/keyboard-tester/workspace.astro'), 'utf8');

// --- static-source extraction (exact strings/constants from the component) ---
function mustMatch(pattern, label) {
  const match = pattern.exec(source);
  assert.ok(match, `missing in KeyboardTester.astro: ${label}`);
  return match;
}

const dtLabels = [...source.matchAll(/<dt>([^<]+)<\/dt>/g)].map((m) => m[1]);
assert.deepEqual(dtLabels, ['Key', 'Code', 'Key code', 'Modifiers']);

const padMatch = mustMatch(/<div data-pad[^>]*tabindex="0"[^>]*aria-label="([^"]+)"/, 'test area');
const readoutInitial = mustMatch(/<p data-readout[^>]*>([^<]+)<\/p>/, 'initial readout')[1];
const countInitial = mustMatch(/<span data-count[^>]*>([^<]+)<\/span>/, 'initial count')[1];
const clearLabel = mustMatch(/<button type="button"[^>]*data-action="clear"[^>]*>([^<]+)<\/button>/, 'clear button')[1];
const statusInitial = mustMatch(/<span class="studio-status" data-status[^>]*>([^<]+)<\/span>/, 'status line')[1];
const historyCap = Number(mustMatch(/historyEl\.children\.length > (\d+)/, 'history cap')[1]);
const preventDefaultCondition = mustMatch(/if \(([^)]+)\) e\.preventDefault\(\);/, 'preventDefault condition')[1];

assert.equal(clearLabel, 'Clear History');
assert.equal(countInitial, '0 key events');
assert.match(readoutInitial, /^Press a key/);
assert.ok(source.includes("pad?.addEventListener('keydown',"), 'keydown listener');
assert.ok(source.includes("pad?.addEventListener('click', () => pad.focus())"), 'click focuses pad');
assert.ok(!source.includes("addEventListener('keyup'"), 'no keyup listener');
assert.ok(source.includes('historyEl.prepend(li)'), 'history prepends (newest first)');
assert.ok(source.includes('historyEl.replaceChildren()'), 'clear empties history');
assert.ok(source.includes("k === ' ' ? 'Space'"), 'describe maps space');
assert.ok(source.includes("e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta'"), 'modifier order Ctrl Alt Shift Meta');
assert.ok(source.includes('modifiers: ${mods}'), 'history entry format');
assert.ok(!source.includes('e.repeat'), 'no e.repeat guard / dedupe');
assert.ok(definition.includes("workflow: 'custom'"), 'custom workflow');
assert.ok(definition.includes("title: 'Keyboard Inspector'"), 'definition title');
assert.ok(workspace.includes("import KeyboardTester from '../../../components/interactive/KeyboardTester.astro'"), 'workspace mounts KeyboardTester');

// --- verbatim state logic from KeyboardTester.astro lines 46-73 ---
const describe = (k) => (k === ' ' ? 'Space' : k === '\t' ? 'Tab' : k.length === 1 ? k : k);

function makeState() {
  return {
    count: 0,
    readout: readoutInitial,
    fields: { key: '—', code: '—', keycode: '—', modifiers: '—' },
    countText: countInitial,
    status: statusInitial,
    history: [],
  };
}

function keydown(state, e) {
  const prevented = !(e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey);
  state.count += 1;
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta'].filter(Boolean).join(' + ') || 'none';
  state.readout = describe(e.key);
  state.fields.key = e.key;
  state.fields.code = e.code || '—';
  state.fields.keycode = String(e.keyCode || e.which || '—');
  state.fields.modifiers = mods;
  state.countText = `${state.count} key event${state.count === 1 ? '' : 's'}`;
  state.status = `Last: ${e.key} (${e.code})`;
  state.history.unshift(`${e.key}  ·  ${e.code}  ·  modifiers: ${mods}`);
  while (state.history.length > historyCap) state.history.pop();
  return prevented;
}

function clear(state) {
  state.count = 0;
  state.history = [];
  state.countText = '0 key events';
  state.readout = 'Press a key…';
  for (const field of ['key', 'code', 'keycode', 'modifiers']) state.fields[field] = '—';
  state.status = 'History cleared. Focus the test area to try another key.';
}

function expected(state, prevented) {
  return {
    readout: state.readout,
    key: state.fields.key,
    code: state.fields.code,
    keycode: state.fields.keycode,
    modifiers: state.fields.modifiers,
    count: state.count,
    countText: state.countText,
    status: state.status,
    history: [...state.history],
    historyCount: state.history.length,
    preventDefault: prevented,
  };
}

// Standard Chromium KeyboardEvent values for the keys used.
const A_LOWER = { key: 'a', code: 'KeyA', keyCode: 65, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false };
const A_UPPER = { key: 'A', code: 'KeyA', keyCode: 65, ctrlKey: false, altKey: false, shiftKey: true, metaKey: false };
const CTRL_A = { key: 'a', code: 'KeyA', keyCode: 65, ctrlKey: true, altKey: false, shiftKey: false, metaKey: false };
const SHIFT_ONLY = { key: 'Shift', code: 'ShiftLeft', keyCode: 16, ctrlKey: false, altKey: false, shiftKey: true, metaKey: false };
const SPACE = { key: ' ', code: 'Space', keyCode: 32, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false };
const TAB = { key: 'Tab', code: 'Tab', keyCode: 9, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false };

const cases = [];
function addCase(entry) {
  cases.push(entry);
}

// 1. Single press of a (live in the spec).
{
  const state = makeState();
  const prevented = keydown(state, A_LOWER);
  const exp = expected(state, prevented);
  assert.equal(exp.readout, 'a');
  assert.deepEqual(exp.history, ['a  ·  KeyA  ·  modifiers: none']);
  addCase({ name: 'press a', live: true, press: 'a', event: A_LOWER, expected: exp });
}

// 2. Single press of A with Shift held (live in the spec as press('A') / Shift+A final state).
{
  const state = makeState();
  const prevented = keydown(state, A_UPPER);
  const exp = expected(state, prevented);
  assert.equal(exp.modifiers, 'Shift');
  assert.equal(exp.code, 'KeyA');
  addCase({ name: 'press A with Shift', live: true, press: 'A', event: A_UPPER, expected: exp });
}

// 3. Sequence a, A, a again: duplicates are NOT deduped, newest is prepended.
{
  const state = makeState();
  keydown(state, A_LOWER);
  const afterFirst = [...state.history];
  keydown(state, A_UPPER);
  const prevented = keydown(state, A_LOWER);
  const exp = expected(state, prevented);
  assert.deepEqual(afterFirst, ['a  ·  KeyA  ·  modifiers: none']);
  assert.equal(exp.historyCount, 3);
  assert.deepEqual(exp.history, [
    'a  ·  KeyA  ·  modifiers: none',
    'A  ·  KeyA  ·  modifiers: Shift',
    'a  ·  KeyA  ·  modifiers: none',
  ]);
  addCase({
    name: 'sequence a, A, a again keeps duplicates newest-first',
    live: true,
    press: ['a', 'A', 'a'],
    events: [A_LOWER, A_UPPER, A_LOWER],
    expected: exp,
  });
}

// 4. Control+A: Ctrl is exempt from preventDefault, so the keydown is still
//    recorded but the browser is not held back. Probe-only (live spec avoids
//    asserting around a browser shortcut side effect).
{
  const state = makeState();
  const prevented = keydown(state, CTRL_A);
  const exp = expected(state, prevented);
  assert.equal(exp.preventDefault, false);
  assert.equal(exp.modifiers, 'Ctrl');
  assert.equal(exp.key, 'a');
  addCase({ name: 'press Control+A', live: false, press: 'Control+a', event: CTRL_A, expected: exp });
}

// 5. Shift alone and Space (probe-only: Space's raw Key value is a single
//    space, which text assertions trim; Shift alone via press('Shift+A')
//    arrives as an extra leading entry, not a final state).
{
  const shiftState = makeState();
  const shiftExp = expected(shiftState, keydown(shiftState, SHIFT_ONLY));
  assert.equal(shiftExp.readout, 'Shift');
  assert.equal(shiftExp.status, 'Last: Shift (ShiftLeft)');
  addCase({ name: 'press Shift alone', live: false, press: 'Shift', event: SHIFT_ONLY, expected: shiftExp });

  const spaceState = makeState();
  const spaceExp = expected(spaceState, keydown(spaceState, SPACE));
  assert.equal(spaceExp.readout, 'Space');
  assert.equal(spaceExp.key, ' ');
  addCase({ name: 'press Space', live: false, press: ' ', event: SPACE, expected: spaceExp });
}

// 6. Tab is exempt from preventDefault (focus moves out of the test area).
{
  const state = makeState();
  const exp = expected(state, keydown(state, TAB));
  assert.equal(exp.preventDefault, false);
  addCase({ name: 'press Tab leaves the test area', live: false, press: 'Tab', event: TAB, expected: exp });
}

// 7. Clear History after presses: history empties, fields reset to em dashes.
{
  const state = makeState();
  keydown(state, A_LOWER);
  keydown(state, A_UPPER);
  clear(state);
  const exp = expected(state, false);
  assert.deepEqual(exp.history, []);
  assert.equal(exp.countText, '0 key events');
  assert.equal(exp.readout, 'Press a key…');
  addCase({
    name: 'clear after presses empties history and resets readouts',
    live: true,
    press: ['a', 'A'],
    action: 'clear',
    expected: exp,
  });
}

// 8. Cap: 30 presses keep count at 30 but trim history to the newest 25.
{
  const state = makeState();
  let prevented = false;
  for (let i = 0; i < 30; i += 1) prevented = keydown(state, A_LOWER);
  const exp = expected(state, prevented);
  assert.equal(exp.count, 30);
  assert.equal(exp.historyCount, historyCap);
  assert.equal(exp.countText, '30 key events');
  addCase({ name: 'history capped at 25 newest while count keeps rising', live: false, press: 'a x30', repeats: 30, event: A_LOWER, expected: exp });
}

assert.equal(historyCap, 25);
assert.equal(preventDefaultCondition, "e.key !== 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey");

const book = {
  note: 'Expectations replicate the keydown/clear logic in src/components/interactive/KeyboardTester.astro (lines 46-73) in .scratch/keyboard-tester-probe/probe.mjs, with standard Chromium KeyboardEvent values for the keys used (a: key a, code KeyA, keyCode 65, no modifiers; A with Shift: key A, code KeyA, keyCode 65, shiftKey true). Live event values are asserted in the browser spec (tests/keyboard-tester-landing.spec.ts). History entries are prepended newest-first, never deduped, and trimmed to the newest 25 while the event count keeps rising. Clear History empties the list and resets every readout.',
  source: {
    component: 'src/components/interactive/KeyboardTester.astro',
    workspaceComponent: 'src/tools/definitions/keyboard-tester/workspace.astro',
    padLabel: padMatch[1],
    padTabIndex: 0,
    readoutInitial,
    countInitial,
    statusInitial,
    labels: { key: dtLabels[0], code: dtLabels[1], keycode: dtLabels[2], modifiers: dtLabels[3] },
    clearLabel,
    preventDefaultCondition,
    modifierOrder: ['Ctrl', 'Alt', 'Shift', 'Meta'],
    historyCap,
    historyOrder: 'prepend (newest first)',
    historyDeduped: false,
    events: 'keydown only; no keyup listener',
  },
  cases,
};

const dest = join(root, 'tests/fixtures/examples/keyboard-tester/cases.json');
writeFileSync(dest, `${JSON.stringify(book, null, 2)}\n`);
console.log(`OK: ${cases.length} cases; source labels=${JSON.stringify(dtLabels)} pad=${JSON.stringify(padMatch[1])} cap=${historyCap}`);
console.log(`cases written to ${dest}`);
for (const entry of cases) console.log(`- ${entry.name}: live=${entry.live} readout=${JSON.stringify(entry.expected.readout)} key=${JSON.stringify(entry.expected.key)} code=${entry.expected.code} modifiers=${entry.expected.modifiers} history=${entry.expected.historyCount}`);
