import type { ReactNode } from 'react';
export function DocumentToolLayout({ toolName, children }: { toolName: string; children: ReactNode }) {
  return <main><h1>{toolName}</h1>{children}</main>;
}
