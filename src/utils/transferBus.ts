type Listener = (count: number) => void;

let activeCount = 0;
const listeners = new Set<Listener>();

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  // 初次订阅时推送一次
  listener(activeCount);
  return () => listeners.delete(listener);
}

function notify() {
  for (const l of listeners) l(activeCount);
}

export function increment(count: number = 1) {
  activeCount = Math.max(0, activeCount + count);
  notify();
}

export function decrement(count: number = 1) {
  activeCount = Math.max(0, activeCount - count);
  notify();
}

export function getCount() {
  return activeCount;
}

export function reset(count: number = 0) {
  activeCount = Math.max(0, count);
  notify();
}





