// node src/flow/run.check.mjs
import assert from 'node:assert/strict';
import * as graphs from './graphs.ts';
import { START, back, current, history, next, status, validate } from './run.ts';

/** Every route through a graph, checking at each step that back undoes next. */
function routes(graph, path = START) {
  assert.ok(path.length < 50, 'endless run');
  const state = status(graph, path);
  if (state === 'done') {
    assert.equal(next(graph, path), path);
    return [path];
  }
  if (state === 'asking') assert.equal(next(graph, path), path, 'must wait for a choice');
  const choices = state === 'asking' ? current(graph, path).ask.options.map((_, i) => i) : [undefined];
  return choices.flatMap((choice) => {
    const after = next(graph, path, choice);
    assert.deepEqual(back(after), path);
    return routes(graph, after);
  });
}

const expected = { chaining: 2, routing: 3, parallel: 1, orchestrator: 2, evaluator: 1, research: 3 };
for (const [name, graph] of Object.entries(graphs)) {
  validate(graph);
  const all = routes(graph);
  assert.equal(all.length, expected[name], name);
  assert.equal(new Set(all.flat()).size, graph.run.length, `${name} has a step nothing reaches`);
  // A payload can only leave a node the run has already been to.
  for (const path of all) path.forEach((index, i) => {
    const { visits } = history(graph, path.slice(0, i));
    for (const key of Object.keys(graph.run[index].move ?? {})) assert.ok(visits[key.split('>')[0]], `${name}: ${key} leaves an unvisited node`);
  });
}

assert.equal(back(START), START);
const ends = routes(graphs.research).map((path) => Object.keys(current(graphs.research, path).move)[0]);
assert.deepEqual(ends, ['approval>send', 'approval>send', 'approval>stop']);
assert.equal(history(graphs.evaluator, routes(graphs.evaluator)[0]).visits.judge, 3);
assert.equal(history(graphs.chaining, [0, 1, 2]).visits.outline, 1);

const bad = (change) => { const g = structuredClone(graphs.chaining); change(g); return () => validate(g); };
assert.throws(bad((g) => { g.run[0].next = 'nowhere'; }), /unknown step "nowhere"/);
assert.throws(bad((g) => { g.run[0].move = { 'brief>gate': 'x' }; }), /unknown edge/);
console.log('flow run logic: ok');
