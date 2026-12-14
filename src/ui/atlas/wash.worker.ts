/// <reference lib="webworker" />
import { Wash, type ChartInput } from './wash';

// Paints the atlas off the main thread: strips of watercolour first, then the traced lines.
const STRIP = 48;
self.onmessage = (e: MessageEvent<ChartInput>) => {
  const wash = new Wash(e.data);
  for (let row = 0; row < wash.H; row += STRIP) {
    const data = wash.rows(row, STRIP);
    (self as DedicatedWorkerGlobalScope).postMessage({ row, data }, [data.buffer]);
  }
  const lines = wash.lines();
  const buffers: ArrayBuffer[] = [lines.hachures.buffer as ArrayBuffer];
  for (const l of lines.coast) buffers.push(l.buffer as ArrayBuffer);
  for (const set of [...lines.contours, ...lines.water]) for (const l of set.lines) buffers.push(l.buffer as ArrayBuffer);
  (self as DedicatedWorkerGlobalScope).postMessage({ lines }, buffers);
};
