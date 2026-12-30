import { setPendingLaunchedPdf } from '@/features/document/logic/pdfLibraryDb';

/** Registers the File Handling consumer before React mounts; routing happens in RootLayout. */
export function registerPwaLaunchConsumer(): void {
  if (typeof window === 'undefined' || !window.launchQueue) return;
  window.launchQueue.setConsumer(async (launchParams) => {
    const handle = launchParams.files?.[0];
    if (!handle) return;
    try {
      setPendingLaunchedPdf(await handle.getFile());
    } catch {
      // Ignore an unreadable OS handle.
    }
  });
}
