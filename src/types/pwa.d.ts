/**
 * Web Platform PWA File Handling API & Extended Notification Options types.
 * Kept in a dedicated ambient declaration file so strict TS (ES2023 + DOM)
 * compiles cleanly across all browsers and CI environments.
 */

export interface PwaFileSystemFileHandle {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<File>;
}

export interface PwaLaunchParams {
  readonly targetURL?: string;
  readonly files: ReadonlyArray<PwaFileSystemFileHandle>;
}

export type PwaLaunchConsumer = (launchParams: PwaLaunchParams) => void | Promise<void>;

export interface PwaLaunchQueue {
  setConsumer(consumer: PwaLaunchConsumer): void;
}

export interface RichNotificationAction {
  action: string;
  title: string;
  icon?: string;
}

export interface RichNotificationOptions extends NotificationOptions {
  image?: string;
  vibrate?: number[];
  renotify?: boolean;
  timestamp?: number;
  actions?: RichNotificationAction[];
}

declare global {
  interface Window {
    launchQueue?: PwaLaunchQueue;
  }
}
