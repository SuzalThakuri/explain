export type Track = 'genai' | 'agentic';
export interface Chapter { slug: string; title: string; summary: string; track: Track; order: number }

export const chapters: Chapter[] = [
  { slug: 'next-token', order: 1, track: 'genai', title: 'Predicting the next token', summary: 'What a language model does each time it writes a word.' },
  { slug: 'tokens-embeddings', order: 2, track: 'genai', title: 'Tokens and embeddings', summary: 'How text becomes numbers, and how meaning becomes distance.' },
  { slug: 'attention', order: 3, track: 'genai', title: 'Attention and transformers', summary: 'How words look at each other to work out what they mean here.' },
  { slug: 'training', order: 4, track: 'genai', title: 'Training, sampling and hallucination', summary: 'How a model learns, how it chooses, and why it can be confidently wrong.' },
  { slug: 'agent-loop', order: 5, track: 'agentic', title: 'The agent loop', summary: 'What changes when a model can act, look at the result and go again.' },
  { slug: 'tools-memory', order: 6, track: 'agentic', title: 'Tools, MCP, memory and retrieval', summary: 'How an agent reaches files, services and facts it was never trained on.' },
  { slug: 'patterns', order: 7, track: 'agentic', title: 'Workflow patterns', summary: 'Five ways to arrange model calls, and when each is worth it.' },
  { slug: 'build-your-own', order: 8, track: 'agentic', title: 'Build your own', summary: 'One research assistant with an approval step, built in three different tools.' },
];
