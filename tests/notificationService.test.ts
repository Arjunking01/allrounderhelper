import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dismissNotificationPrompt,
  getNotificationPermission,
  loadNotificationPrefs,
  shouldShowNotificationPrompt,
  showAppNotification,
  updateNotificationPrefs,
} from '@/services/notificationService';

describe('notificationService', () => {
  const originalNotification = globalThis.Notification;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'Notification', {
      value: originalNotification,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('respects prompt dismissal cooldown when permission is default', () => {
    const MockNotification = vi.fn() as unknown as typeof Notification;
    Object.defineProperty(MockNotification, 'permission', { value: 'default', configurable: true });
    Object.defineProperty(globalThis, 'Notification', {
      value: MockNotification,
      configurable: true,
      writable: true,
    });

    expect(getNotificationPermission()).toBe('default');
    expect(shouldShowNotificationPrompt()).toBe(true);

    dismissNotificationPrompt();
    expect(shouldShowNotificationPrompt()).toBe(false);
  });

  it('delivers notifications via ServiceWorkerRegistration.showNotification when available', async () => {
    const showNotification = vi.fn().mockResolvedValue(undefined);
    const MockNotification = vi.fn() as unknown as typeof Notification;
    Object.defineProperty(MockNotification, 'permission', { value: 'granted', configurable: true });
    Object.defineProperty(globalThis, 'Notification', {
      value: MockNotification,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: Promise.resolve({ showNotification }) },
      configurable: true,
    });

    const delivered = await showAppNotification({
      title: 'Exam Tomorrow',
      body: 'Physics Paper 1 at 9:00 AM',
      url: '/productivity/exam-countdown',
      category: 'exams',
    });

    expect(delivered).toBe(true);
    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(showNotification).toHaveBeenCalledWith(
      'Exam Tomorrow',
      expect.objectContaining({
        body: 'Physics Paper 1 at 9:00 AM',
        icon: '/icons/icon-192.png',
        badge: '/icons/notification-badge-96.png',
      })
    );
  });

  it('suppresses notifications when category is disabled in user preferences', async () => {
    const showNotification = vi.fn().mockResolvedValue(undefined);
    const MockNotification = vi.fn() as unknown as typeof Notification;
    Object.defineProperty(MockNotification, 'permission', { value: 'granted', configurable: true });
    Object.defineProperty(globalThis, 'Notification', {
      value: MockNotification,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: Promise.resolve({ showNotification }) },
      configurable: true,
    });

    updateNotificationPrefs((prev) => ({
      ...prev,
      categories: { ...prev.categories, exams: false },
    }));
    expect(loadNotificationPrefs().categories.exams).toBe(false);

    const delivered = await showAppNotification({
      title: 'Exam Tomorrow',
      body: 'Should be suppressed',
      category: 'exams',
    });

    expect(delivered).toBe(false);
    expect(showNotification).not.toHaveBeenCalled();
  });
});
