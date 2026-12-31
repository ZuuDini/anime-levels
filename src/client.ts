import { demoSend } from './demo';
import type { Preview } from './api/mal';
import type { FinishResult, Request, State } from './state';

export const isExtension = typeof chrome !== 'undefined' && !!chrome.runtime?.id;

/** Talks to the background worker, or to sample data when opened as a plain web page. */
async function send(req: Request): Promise<unknown> {
  if (!isExtension) return demoSend(req);
  const reply = await chrome.runtime.sendMessage(req);
  if (reply?.error) throw new Error(reply.error);
  return reply?.value;
}
export const ask = (req: Exclude<Request, { type: 'finish' | 'preview' }>) => send(req) as Promise<State>;
export const previewShow = (id: number) => send({ type: 'preview', id }) as Promise<Preview>;
export const finishShow = (id: number) => send({ type: 'finish', id }) as Promise<FinishResult>;
