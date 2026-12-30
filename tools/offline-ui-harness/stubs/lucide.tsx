import { createElement } from 'react';
const mk = (name: string) => (p: { size?: number; className?: string }) => createElement('svg', { 'data-icon': name, width: p.size ?? 16, height: p.size ?? 16, 'aria-hidden': 'true' });
export const Lock = mk('Lock'), Eye = mk('Eye'), EyeOff = mk('EyeOff'), UploadCloud = mk('UploadCloud'), Loader2 = mk('Loader2'),
  CheckCircle2 = mk('CheckCircle2'), XCircle = mk('XCircle'), Download = mk('Download'), RotateCcw = mk('RotateCcw'), FileCheck2 = mk('FileCheck2');
