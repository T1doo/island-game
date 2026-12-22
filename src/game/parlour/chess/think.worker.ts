/// <reference lib="webworker" />
import { think, type Ask } from './think';

// The other side of the board thinks off the main thread, for up to two seconds.
self.onmessage = (e: MessageEvent<Ask>) => { (self as DedicatedWorkerGlobalScope).postMessage({ id: e.data.id, move: think(e.data) }); };
