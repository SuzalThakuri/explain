import type { FlowGraph } from '../../flow/types.ts';

// Invented data. The visitor plays the outside world: what comes back decides how long the loop runs.
const goal = 'Book a table for four on Friday at 19:00.';
const ask = 'book_table(Friday, 19:00, 4 people)';
const retry = 'book_table(Friday, 19:30, 4 people)';
const booked = 'Booked. Reference 4471.';
const booked2 = 'Booked. Reference 4472.';

export const booking: FlowGraph = {
  title: 'A booking agent with a limit of three requests',
  nodes: {
    goal: { label: 'Goal', kind: 'input', at: [0, 0] },
    model: { label: 'Model', kind: 'model', at: [1, 0] },
    app: { label: 'Your code', kind: 'code', at: [2, 0] },
    tool: { label: 'Booking site', kind: 'tool', at: [3, 0] },
    reply: { label: 'Reply', kind: 'output', at: [2, 1] },
    stopped: { label: 'Stopped', kind: 'output', at: [3, 1] },
  },
  edges: { 'goal>model': '', 'model>app': 'request', 'app>tool': '', 'tool>app': '', 'app>model': 'result', 'model>reply': 'done', 'app>stopped': 'limit' },
  run: [
    { makes: { goal }, note: 'You give the goal. Nobody has written down which steps it will take.' },
    { move: { 'goal>model': goal }, makes: { model: ask }, note: 'The model decides on an action and writes it as a request. No table is booked yet.' },
    { move: { 'model>app': ask }, makes: { app: 'Request 1 of 3: allowed' }, note: 'Your code reads the request, counts it and checks that this tool is allowed.' },
    {
      move: { 'app>tool': ask },
      note: 'Your code calls the booking site. You are the booking site now.',
      ask: { question: 'What does the booking site answer?', options: [{ label: 'Table booked', next: 'booked' }, { label: 'Full at 19:00', next: 'full' }, { label: 'An error, every time', next: 'error' }] },
    },
    { id: 'booked', makes: { tool: booked }, note: 'The table exists now, in the booking site. The model does not know that yet.' },
    { move: { 'tool>app': booked }, note: 'The answer comes back to your code, which adds it to the conversation.' },
    { move: { 'app>model': booked }, makes: { model: 'No more actions needed' }, note: 'The model reads the reference number. The goal is met, so it asks for nothing more.' },
    { move: { 'model>reply': 'Your table is booked for Friday at 19:00. Reference 4471.' }, note: 'A reply with no request in it ends the loop. One trip round was enough.', next: 'end' },
    { id: 'full', makes: { tool: 'Full at 19:00. Free at 19:30.' }, note: 'Not what was asked for, but useful. The model could not have known this beforehand.' },
    { move: { 'tool>app': 'Full at 19:00. Free at 19:30.' }, note: 'Your code passes the answer on. It does not decide what to do about it.' },
    { move: { 'app>model': 'Full at 19:00. Free at 19:30.' }, makes: { model: retry }, note: 'The model changes its plan because of what it read. A stricter goal would have made it ask you first.' },
    { move: { 'model>app': retry }, makes: { app: 'Request 2 of 3: allowed' }, note: 'Second trip round the same loop, with a different request.' },
    { move: { 'app>tool': retry }, makes: { tool: booked2 }, note: 'This time there is a table.' },
    { move: { 'tool>app': booked2 }, note: 'The result comes back the same way as before.' },
    { move: { 'app>model': booked2 }, makes: { model: 'No more actions needed' }, note: 'The model now has the goal, both requests and both answers in front of it.' },
    { move: { 'model>reply': '19:00 was full, so I booked 19:30. Reference 4472.' }, note: 'The reply can explain the change because the first answer is still in the conversation.', next: 'end' },
    { id: 'error', makes: { tool: 'Error: try again later' }, note: 'The site is down. The message gives the model nothing to correct.' },
    { move: { 'tool>app': 'Error: try again later' }, note: 'Your code reports the failure honestly instead of hiding it.' },
    { move: { 'app>model': 'Error: try again later' }, makes: { model: ask }, note: 'The model tries the same request again. That is reasonable once.' },
    { move: { 'model>app': ask }, makes: { app: 'Request 2 of 3: allowed' }, note: 'Your code counts again.' },
    { move: { 'app>tool': ask }, makes: { tool: 'Error: try again later' }, note: 'Same request, same error.' },
    { move: { 'tool>app': 'Error: try again later' }, note: 'Nothing new has been learned on this trip.' },
    { move: { 'app>model': 'Error: try again later' }, makes: { model: ask }, note: 'The model still wants to try. Nothing in the model itself guarantees that it will give up.' },
    { move: { 'model>app': ask }, makes: { app: 'Request 3 of 3: last one' }, note: 'This is the last request your code will accept.' },
    { move: { 'app>tool': ask }, makes: { tool: 'Error: try again later' }, note: 'The site is still down.' },
    { move: { 'tool>app': 'Error: try again later' }, makes: { app: 'Limit reached' }, note: 'Your code does not go back to the model this time.' },
    { move: { 'app>stopped': 'No table booked. Stopped after 3 requests.' }, note: 'Ordinary code ended the loop, and it can say truthfully that there is no booking.', next: 'end' },
  ],
};
