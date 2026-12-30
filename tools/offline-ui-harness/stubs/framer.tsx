import { createElement, forwardRef, Fragment, type ReactNode } from 'react';
const strip = ({ initial, animate, exit, transition, ...rest }: any) => rest;
export const motion: any = new Proxy({}, { get: (_t, tag: string) => forwardRef((p: any, ref) => createElement(tag, { ...strip(p), ref })) });
export const AnimatePresence = ({ children }: { children?: ReactNode }) => createElement(Fragment, null, children);
