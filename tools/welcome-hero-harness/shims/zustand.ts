import { useSyncExternalStore } from 'react';
export function create<T>(init: (set: any, get: any) => T) {
  let state: T; const ls = new Set<() => void>();
  const set = (p: any) => { state = { ...state, ...(typeof p === 'function' ? p(state) : p) }; ls.forEach((l) => l()); };
  const get = () => state; state = init(set, get);
  const hook: any = (sel: (s: T) => any = (s) => s as any) => useSyncExternalStore((cb) => { ls.add(cb); return () => ls.delete(cb); }, () => sel(state));
  hook.getState = get; hook.setState = set; return hook;
}
