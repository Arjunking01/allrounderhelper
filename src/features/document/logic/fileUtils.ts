interface NativeAndroidDownloadBridge {
  saveDataUrl?: (dataUrl: string, fileName: string, mimeType: string) => void;
}

export function downloadBlob(blob: Blob, fileName: string) {
  const bridge =
    typeof window !== 'undefined'
      ? (window as unknown as { AndroidDownloadBridge?: NativeAndroidDownloadBridge }).AndroidDownloadBridge
      : undefined;
  if (bridge && typeof bridge.saveDataUrl === 'function') {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        bridge.saveDataUrl?.(reader.result, fileName, blob.type || 'application/octet-stream');
      }
    };
    reader.readAsDataURL(blob);
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function readAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return file.arrayBuffer();
}

export function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}
