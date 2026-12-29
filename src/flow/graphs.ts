import type { FlowGraph } from './types.ts';

// The five patterns follow Anthropic's "Building effective agents". All payloads are made up.

export const chaining: FlowGraph = {
  title: 'Prompt chaining with a gate',
  nodes: {
    brief: { label: 'Brief', kind: 'input', at: [0, 0] },
    outline: { label: 'Outline', kind: 'model', at: [1, 0] },
    gate: { label: 'Gate', kind: 'code', at: [2, 0] },
    write: { label: 'Write', kind: 'model', at: [3, 0] },
    stop: { label: 'Stop', kind: 'output', at: [3, 1] },
    translate: { label: 'Translate', kind: 'model', at: [4, 0] },
    result: { label: 'Result', kind: 'output', at: [5, 0] },
  },
  edges: { 'brief>outline': '', 'outline>gate': '', 'gate>write': 'pass', 'gate>stop': 'fail', 'write>translate': '', 'translate>result': '' },
  run: [
    { makes: { brief: 'Announce dark mode. Say it needs iOS 17.' }, note: 'One job is split into small calls that run in a fixed order.' },
    {
      move: { 'brief>outline': 'Announce dark mode. Say it needs iOS 17.' },
      note: 'The first call only plans. A short outline is cheap to check and cheap to throw away.',
      ask: { question: 'What does the model write?', options: [{ label: 'A complete outline', next: 'good' }, { label: 'One with a gap', next: 'gap' }] },
    },
    { id: 'good', makes: { outline: '1. Dark mode is here. 2. Turn it on in Settings. 3. Needs iOS 17.' }, note: 'The outline covers every point in the brief.' },
    { move: { 'outline>gate': '1. Dark mode is here. 2. Turn it on in Settings. 3. Needs iOS 17.' }, makes: { gate: 'Pass: 3 points, "iOS 17" found' }, note: 'The gate is ordinary code, not a model. It counts the points and looks for the version number.' },
    { move: { 'gate>write': '1. Dark mode is here. 2. Turn it on in Settings. 3. Needs iOS 17.' }, makes: { write: 'Dark mode is here. Turn it on in Settings. You need iOS 17.' }, note: 'The outline passed, so the second call writes from it. It never has to plan and write at once.' },
    { move: { 'write>translate': 'Dark mode is here. Turn it on in Settings. You need iOS 17.' }, makes: { translate: 'El modo oscuro ya está aquí. Actívalo en Ajustes. Necesitas iOS 17.' }, note: 'The third call has one task: translate finished text.' },
    { move: { 'translate>result': 'El modo oscuro ya está aquí. Actívalo en Ajustes. Necesitas iOS 17.' }, note: 'Three easy calls took the place of one hard one. The cost is time, because each call waits for the last.', next: 'end' },
    { id: 'gap', makes: { outline: '1. Dark mode is here. 2. Turn it on in Settings.' }, note: 'The outline reads well, but it dropped the iOS version.' },
    { move: { 'outline>gate': '1. Dark mode is here. 2. Turn it on in Settings.' }, makes: { gate: 'Fail: "iOS 17" not found' }, note: 'The gate looks for the version number and does not find it.' },
    { move: { 'gate>stop': 'Fail: "iOS 17" not found' }, note: 'The chain stops here. The mistake was caught before two more calls built on it.', next: 'end' },
  ],
};

export const routing: FlowGraph = {
  title: 'Routing',
  nodes: {
    message: { label: 'Message', kind: 'input', at: [0, 1] },
    router: { label: 'Router', kind: 'model', at: [1, 1] },
    billing: { label: 'Billing', kind: 'model', at: [2, 0] },
    technical: { label: 'Technical', kind: 'model', at: [2, 1] },
    general: { label: 'General', kind: 'model', at: [2, 2] },
    reply: { label: 'Reply', kind: 'output', at: [3, 1] },
  },
  edges: { 'message>router': '', 'router>billing': '', 'router>technical': '', 'router>general': '', 'billing>reply': '', 'technical>reply': '', 'general>reply': '' },
  run: [
    {
      makes: { message: 'A customer writes in' },
      note: 'Support messages differ, and one prompt that handles them all tends to handle each a little worse.',
      ask: { question: 'Which message arrives?', options: [{ label: 'Charged twice', next: 'billing' }, { label: 'App crashes', next: 'technical' }, { label: 'Opening hours', next: 'general' }] },
    },
    { id: 'billing', move: { 'message>router': 'I was charged twice for order 1182.' }, makes: { router: 'Category: billing' }, note: 'The router does not answer. It only names the category, here because the message is about a charge.' },
    { move: { 'router>billing': 'I was charged twice for order 1182.' }, makes: { billing: 'I can see two charges for order 1182. I have asked for one to be refunded.' }, note: 'The billing prompt holds the refund rules and can look up orders. The other two never run.' },
    { move: { 'billing>reply': 'I can see two charges for order 1182. I have asked for one to be refunded.' }, note: 'The customer gets a specialist answer, from two calls.', next: 'end' },
    { id: 'technical', move: { 'message>router': 'The app closes when I open Photos.' }, makes: { router: 'Category: technical' }, note: 'The router reads a fault report, so it picks technical.' },
    { move: { 'router>technical': 'The app closes when I open Photos.' }, makes: { technical: 'Please update to 4.2, which fixes this. Still closing? Send me your phone model.' }, note: 'Hard questions can go to a larger, slower model without paying for it on every message.' },
    { move: { 'technical>reply': 'Please update to 4.2, which fixes this. Still closing? Send me your phone model.' }, note: 'You can rewrite the technical prompt without any risk to billing answers.', next: 'end' },
    { id: 'general', move: { 'message>router': 'Are you open on Sunday?' }, makes: { router: 'Category: general' }, note: 'No charge and no fault, so the router picks general.' },
    { move: { 'router>general': 'Are you open on Sunday?' }, makes: { general: 'Yes, from 10 to 4.' }, note: 'Easy, common questions can go to a small, cheap model.' },
    { move: { 'general>reply': 'Yes, from 10 to 4.' }, note: 'If the router picks wrongly, everything after it is wrong too. Test the router on its own.', next: 'end' },
  ],
};

const change = 'Adds /export, which runs the filter from the URL and emails a CSV.';
export const parallel: FlowGraph = {
  title: 'Parallelization',
  nodes: {
    change: { label: 'Change', kind: 'input', at: [0, 1] },
    security: { label: 'Security', kind: 'model', at: [1, 0] },
    speed: { label: 'Speed', kind: 'model', at: [1, 1] },
    clarity: { label: 'Clarity', kind: 'model', at: [1, 2] },
    combine: { label: 'Combine', kind: 'code', at: [2, 1] },
    result: { label: 'Result', kind: 'output', at: [3, 1] },
  },
  edges: { 'change>security': '', 'change>speed': '', 'change>clarity': '', 'security>combine': '', 'speed>combine': '', 'clarity>combine': '', 'combine>result': '' },
  run: [
    { makes: { change: change }, note: 'A code change needs three kinds of review, and none of them depends on the others.' },
    {
      move: { 'change>security': change, 'change>speed': change, 'change>clarity': change },
      makes: { security: 'High: the filter goes straight into SQL.', speed: 'Medium: loads every row into memory.', clarity: 'Fine: names match the rest.' },
      note: 'All three calls start together. Each reads the same change with a different instruction, so each gives one concern its full attention.',
    },
    {
      move: { 'security>combine': 'High: the filter goes straight into SQL.', 'speed>combine': 'Medium: loads every row into memory.', 'clarity>combine': 'Fine: names match the rest.' },
      makes: { combine: 'Block the merge: 1 high, 1 medium.' },
      note: 'Code waits for all three, then applies a rule: any high finding blocks the merge.',
    },
    { move: { 'combine>result': 'Block the merge: 1 high, 1 medium.' }, note: 'The wait was as long as the slowest call, not all three added up. You can also run the same prompt several times and take a vote.', next: 'end' },
  ],
};

export const orchestrator: FlowGraph = {
  title: 'Orchestrator and workers',
  nodes: {
    task: { label: 'Task', kind: 'input', at: [0, 1] },
    lead: { label: 'Orchestrator', kind: 'model', at: [1, 1] },
    one: { label: 'Worker 1', kind: 'model', at: [2, 0] },
    two: { label: 'Worker 2', kind: 'model', at: [2, 1] },
    three: { label: 'Worker 3', kind: 'model', at: [2, 2] },
    join: { label: 'Synthesizer', kind: 'model', at: [3, 1] },
    result: { label: 'Result', kind: 'output', at: [4, 1] },
  },
  edges: { 'task>lead': '', 'lead>one': '', 'lead>two': '', 'lead>three': '', 'one>join': '', 'two>join': '', 'three>join': '', 'join>result': '' },
  run: [
    {
      makes: { task: 'A coding task arrives' },
      note: 'Here nobody knows in advance how many pieces the work has. That depends on the task.',
      ask: { question: 'Which task do you give it?', options: [{ label: 'Rename a field everywhere', next: 'rename' }, { label: 'Fix a login message', next: 'typo' }] },
    },
    { id: 'rename', move: { 'task>lead': 'Rename userId to accountId everywhere.' }, makes: { lead: '3 subtasks: API, web app, docs' }, note: 'A model reads the code and decides the split. This is the difference from parallelization, where you fix the split beforehand.' },
    {
      move: { 'lead>one': 'Rename it in the API.', 'lead>two': 'Rename it in the web app.', 'lead>three': 'Rename it in the docs.' },
      makes: { one: '6 files changed. Old name still accepted.', two: '11 files changed.', three: '2 pages changed.' },
      note: 'Each worker gets its own instruction, written by the orchestrator a moment ago.',
    },
    { move: { 'one>join': '6 files changed. Old name still accepted.', 'two>join': '11 files changed.', 'three>join': '2 pages changed.' }, makes: { join: '19 files renamed. The API still accepts userId for now.' }, note: 'One more call reads all the results together and checks that they fit.' },
    { move: { 'join>result': '19 files renamed. The API still accepts userId for now.' }, note: 'This took five model calls. Go back and try the small task to see how the count changes.', next: 'end' },
    { id: 'typo', move: { 'task>lead': 'The login error says "pasword". Fix it.' }, makes: { lead: '1 subtask: web app' }, note: 'The orchestrator finds the text in one file, so it asks for one worker.' },
    { move: { 'lead>two': 'Correct "pasword" in the login error.' }, makes: { two: '1 file changed.' }, note: 'Two workers stay idle. The same workflow took a different shape because the task was different.' },
    { move: { 'two>join': '1 file changed.' }, makes: { join: 'Login error corrected in 1 file.' }, note: 'With one result there is little to join. For work this small, a single call would have been cheaper.' },
    { move: { 'join>result': 'Login error corrected in 1 file.' }, note: 'The flexibility has a price: you cannot tell beforehand how many calls a task will use.', next: 'end' },
  ],
};

const s1 = "We're so sorry about this morning's unexpected downtime";
const s2 = "Checkout is working again after this morning's outage";
const s3 = "Checkout is fixed after this morning's outage";
export const evaluator: FlowGraph = {
  title: 'Evaluator and optimizer',
  nodes: {
    brief: { label: 'Brief', kind: 'input', at: [0, 0] },
    writer: { label: 'Writer', kind: 'model', at: [1, 0] },
    judge: { label: 'Evaluator', kind: 'model', at: [2, 0] },
    result: { label: 'Accepted', kind: 'output', at: [3, 0] },
  },
  edges: { 'brief>writer': '', 'writer>judge': '', 'judge>writer': 'retry', 'judge>result': 'pass' },
  run: [
    { makes: { brief: 'Email subject, under 50 characters. Say what broke and that it is fixed.' }, note: 'The brief has rules you can check. Without clear rules, the evaluator has nothing firm to judge.' },
    { move: { 'brief>writer': 'Email subject, under 50 characters. Say what broke and that it is fixed.' }, makes: { writer: s1 }, note: 'The writer makes a first attempt. It is polite, but look at it against the brief.' },
    { move: { 'writer>judge': s1 }, makes: { judge: `Fail. ${s1.length} characters. Does not say what broke or that it is fixed.` }, note: 'A second call with its own prompt compares the attempt with each rule. This round fails on all three.' },
    { move: { 'judge>writer': `Fail. ${s1.length} characters. Does not say what broke or that it is fixed.` }, makes: { writer: s2 }, note: 'The reasons go back, not only the verdict. The writer now knows what to change.' },
    { move: { 'writer>judge': s2 }, makes: { judge: `Fail. Content is right, but ${s2.length} characters is over 50.` }, note: 'Better, and still a fail. The content is right and the length is not.' },
    { move: { 'judge>writer': `Fail. Content is right, but ${s2.length} characters is over 50.` }, makes: { writer: s3 }, note: 'Only one problem is left, so the writer changes only that: "working again" becomes "fixed".' },
    { move: { 'writer>judge': s3 }, makes: { judge: `Pass. ${s3.length} characters, says what broke and that it is fixed.` }, note: 'Every rule is met, so the loop ends. In real use, also set a maximum number of rounds.' },
    { move: { 'judge>result': s3 }, note: 'Six model calls for one subject line. Use this when a clear check exists and feedback really improves the work.', next: 'end' },
  ],
};

const plan = '1. Search for venues with 40 seats. 2. Read prices and dates. 3. Draft an email.';
const facts = 'Mill Hall: 60 seats, £400, free 14 May, step-free. Dock 4: 35 seats. The Annex: full in May.';
const draft1 = 'Hi all, I suggest Mill Hall on 14 May. It has 60 seats and costs £400.';
const draft2 = 'Hi all, I suggest Mill Hall on 14 May. It has 60 seats, costs £400 and is step-free.';
export const research: FlowGraph = {
  title: 'Research assistant with approval',
  nodes: {
    question: { label: 'Question', kind: 'input', at: [0, 0.5] },
    plan: { label: 'Plan', kind: 'model', at: [1, 0.5] },
    search: { label: 'Search', kind: 'tool', at: [2, 0.5] },
    read: { label: 'Read', kind: 'tool', at: [3, 0.5] },
    draft: { label: 'Draft', kind: 'model', at: [4, 0.5] },
    approval: { label: 'Approval', kind: 'person', at: [5, 0.5] },
    send: { label: 'Send', kind: 'tool', at: [6, 0] },
    stop: { label: 'Stop', kind: 'output', at: [6, 1] },
  },
  edges: { 'question>plan': '', 'plan>search': '', 'search>read': '', 'read>draft': '', 'draft>approval': '', 'approval>draft': 'revise', 'approval>send': 'yes', 'approval>stop': 'stop' },
  run: [
    { makes: { question: 'Find a venue for 40 people in May and email the team.' }, note: 'The request ends in an action that cannot be undone: an email to real people.' },
    { move: { 'question>plan': 'Find a venue for 40 people in May and email the team.' }, makes: { plan }, note: 'The model writes its steps down first, so you can see what it intends to do.' },
    { move: { 'plan>search': 'venue hire 40 people May' }, makes: { search: '3 results: Mill Hall, Dock 4, The Annex' }, note: 'A search tool runs the query. It returns names and links, which is not enough to choose from.' },
    { move: { 'search>read': 'Mill Hall, Dock 4, The Annex' }, makes: { read: facts }, note: 'A second tool opens each page and brings back the facts. The draft will rest on these, not on what the model remembers.' },
    { move: { 'read>draft': facts }, makes: { draft: draft1 }, note: 'Only Mill Hall has the seats and a free date, so the draft recommends it.' },
    {
      move: { 'draft>approval': draft1 },
      note: 'The run is paused. Nothing is sent until a person answers, and here that person is you. The draft leaves out that the hall is step-free.',
      ask: { question: 'Send this email?', options: [{ label: 'Approve and send', next: 'send1' }, { label: 'Reject: mention step-free access', next: 'revise' }] },
    },
    { id: 'send1', move: { 'approval>send': draft1 }, makes: { send: 'Sent to 8 people' }, note: 'You approved, so the email tool runs with exactly the text you saw.', next: 'end' },
    { id: 'revise', move: { 'approval>draft': 'Rejected: mention step-free access.' }, makes: { draft: draft2 }, note: 'Your reason goes back to the model with the first draft. It revises the email and does not search again.' },
    {
      move: { 'draft>approval': draft2 },
      note: 'The new draft needs its own approval. Your first answer does not carry over.',
      ask: { question: 'Send the revised email?', options: [{ label: 'Approve and send', next: 'send2' }, { label: 'Reject again', next: 'halt' }] },
    },
    { id: 'send2', move: { 'approval>send': draft2 }, makes: { send: 'Sent to 8 people' }, note: 'You approved the second draft, so that version is the one that goes out.', next: 'end' },
    { id: 'halt', move: { 'approval>stop': 'Rejected twice.' }, makes: { stop: 'Nothing sent. Draft saved.' }, note: 'After two rejections the assistant stops and leaves the draft for you to finish. A limit keeps it from looping forever.', next: 'end' },
  ],
};
