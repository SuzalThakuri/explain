// Run logic with no DOM. A run is the list of step indexes visited so far, so
// going back is dropping the last one, whatever branch led there.
import type { FlowGraph, FlowStep } from './types.ts';

export type Path = readonly number[];
export const START: Path = [0];

export const current = (graph: FlowGraph, path: Path): FlowStep => graph.run[path[path.length - 1]];

/** Index of the step after `path`, or null at the end or while a choice is open. */
function following(graph: FlowGraph, path: Path, choice?: number): number | null {
  const step = current(graph, path);
  const target = step.ask ? (choice === undefined ? 'end' : step.ask.options[choice]?.next ?? 'end') : step.next;
  if (target === 'end') return null;
  const index = target === undefined ? path[path.length - 1] + 1 : graph.run.findIndex((s) => s.id === target);
  return index in graph.run ? index : null;
}

export function next(graph: FlowGraph, path: Path, choice?: number): Path {
  const index = following(graph, path, choice);
  return index === null ? path : [...path, index];
}

export const back = (path: Path): Path => (path.length > 1 ? path.slice(0, -1) : path);

export function status(graph: FlowGraph, path: Path): 'ready' | 'asking' | 'done' {
  if (current(graph, path).ask) return 'asking';
  return following(graph, path) === null ? 'done' : 'ready';
}

/** Nodes a step lights: everything a payload reaches, plus everything that produces something. */
export const lit = (step: FlowStep): string[] => [
  ...new Set([...Object.keys(step.move ?? {}).map((key) => key.split('>')[1]), ...Object.keys(step.makes ?? {})]),
];

/** How many times the run has reached each node, and which edges have been used. */
export function history(graph: FlowGraph, path: Path) {
  const visits: Record<string, number> = {};
  const edges = new Set<string>();
  for (const index of path) {
    const step = graph.run[index];
    // A step with no move continues work on a node already reached, so it is not another visit.
    for (const id of lit(step)) visits[id] = (visits[id] ?? 0) + (step.move || !visits[id] ? 1 : 0);
    for (const key of Object.keys(step.move ?? {})) edges.add(key);
  }
  return { visits, edges };
}

/** Throws on a typo in a hand-written graph, so it shows up when the page is built. */
export function validate(graph: FlowGraph): void {
  const fail = (message: string) => { throw new Error(`Flow "${graph.title}": ${message}`); };
  if (!graph.run.length) fail('run is empty');
  const ids = graph.run.flatMap((s) => s.id ?? []);
  if (new Set(ids).size !== ids.length || ids.includes('end')) fail('step ids must be unique and not "end"');
  for (const key of Object.keys(graph.edges))
    for (const id of key.split('>')) if (!(id in graph.nodes)) fail(`edge "${key}" names unknown node "${id}"`);
  graph.run.forEach((step, i) => {
    for (const key of Object.keys(step.move ?? {})) if (!(key in graph.edges)) fail(`step ${i} moves along unknown edge "${key}"`);
    for (const id of Object.keys(step.makes ?? {})) if (!(id in graph.nodes)) fail(`step ${i} names unknown node "${id}"`);
    if (!lit(step).length) fail(`step ${i} needs move or makes`);
    for (const to of [step.next, ...(step.ask?.options.map((o) => o.next) ?? [])])
      if (to !== undefined && to !== 'end' && !ids.includes(to)) fail(`step ${i} goes to unknown step "${to}"`);
  });
}
