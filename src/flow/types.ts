export type EdgeKey = `${string}>${string}`;

export interface FlowNode {
  label: string;
  /** Shown under the label, and sets the node's shape. */
  kind: 'input' | 'output' | 'model' | 'code' | 'tool' | 'person';
  /** [column, row] from 0. Halves are fine. Columns become rows on narrow screens, so keep rows to 3 or fewer. */
  at: [column: number, row: number];
}

export interface FlowStep {
  /** Only needed if another step jumps here. */
  id?: string;
  /** What travels along each edge: { 'router>billing': 'My card was charged twice' }. Several keys travel at once. */
  move?: Record<EdgeKey, string>;
  /** What each node produces once the payload has arrived. */
  makes?: Record<string, string>;
  /** Why this happens, in a sentence or two. */
  note: string;
  /** Stops the run until the visitor picks one. */
  ask?: { question: string; options: { label: string; next: string }[] };
  /** Step id to go to, or 'end'. Without it the run goes to the next step in the list. */
  next?: string;
}

export interface FlowGraph {
  title: string;
  nodes: Record<string, FlowNode>;
  /** 'from>to': label ('' for none). Connect neighbouring columns; an edge to an earlier column is drawn as a loop. */
  edges: Record<EdgeKey, string>;
  run: FlowStep[];
}
