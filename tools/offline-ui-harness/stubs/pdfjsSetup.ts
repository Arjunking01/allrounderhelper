import * as pdfjsLib from 'pdfjs-dist';
let init = false;
export function getPdfjs() {
  if ((window as any).__pdfjsFail) throw new Error('pdf.js failed to initialise');
  if (!init) { (pdfjsLib as any).GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'; init = true; }
  const real = pdfjsLib as any;
  return { getDocument: (src: any) => { ((window as any).__getDocCalls ||= []).push(src.password === undefined ? '<none>' : '<pw>'); return real.getDocument(src); } };
}
