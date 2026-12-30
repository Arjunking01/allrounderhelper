import React from 'react';
const STRIP = new Set(['initial','animate','exit','transition','whileInView','viewport','whileHover','whileTap']);
const cache: Record<string, any> = {};
export const motion: any = new Proxy({}, { get: (_t, tag: string) => cache[tag] ??= React.forwardRef((props: any, ref) => {
  const rest: any = {}; for (const k in props) if (!STRIP.has(k)) rest[k] = props[k];
  return React.createElement(tag, { ...rest, ref });
}) });
export const AnimatePresence = ({ children }: any) => <>{children}</>;
