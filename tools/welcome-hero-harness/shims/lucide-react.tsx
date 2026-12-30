import React from 'react';
const mk = (d: string) => ({ size = 24, ...p }: any) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...p}><path d={d} /></svg>;
export const ArrowRight = mk('M5 12h14M13 6l6 6-6 6');
export const RotateCcw = mk('M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5');
export const Square = mk('M5 5h14v14H5z');
export const Volume2 = mk('M11 5 6 9H2v6h4l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12');
export const VolumeX = mk('M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6');
