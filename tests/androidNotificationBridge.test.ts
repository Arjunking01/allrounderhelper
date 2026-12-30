import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cancelBackgroundTimerNotification,
  getNotificationPermission,
  isNotificationSupported,
  scheduleBackgroundTimerNotification,
  showAppNotification,
} from '@/services/notificationService';

describe('AndroidNotificationBridge routing', () => {
  afterEach(() => {
    delete (window as unknown as { AndroidNotificationBridge?: unknown }).AndroidNotificationBridge;
    localStorage.clear();
  });

  it('routes support, permission, show, schedule, and cancel through AndroidNotificationBridge inside APK', async () => {
    const showNotification = vi.fn(() => true);
    const scheduleNotification = vi.fn();
    const cancelNotification = vi.fn();

    window.AndroidNotificationBridge = {
      getPermission: () => 'granted',
      requestPermission: vi.fn(),
      showNotification,
      scheduleNotification,
      cancelNotification,
    };

    expect(isNotificationSupported()).toBe(true);
    expect(getNotificationPermission()).toBe('granted');

    const shown = await showAppNotification({
      title: 'DBMS · Period',
      body: '10:00 AM · Tap Present or Absent right here.',
      url: '/academic-tools/attendance-calculator',
      tag: 'ar-period-dbms',
      category: 'calendar',
    });
    expect(shown).toBe(true);
    expect(showNotification).toHaveBeenCalledWith(
      'DBMS · Period',
      '10:00 AM · Tap Present or Absent right here.',
      '/academic-tools/attendance-calculator',
      'ar-period-dbms'
    );

    await scheduleBackgroundTimerNotification({
      id: 'focus-1',
      fireAt: Date.now() + 60_000,
      title: 'Focus complete',
      body: '25 min logged to your study progress.',
      url: '/productivity/focus-mode',
      tag: 'ar-focus-complete',
    });
    expect(scheduleNotification).toHaveBeenCalledTimes(1);
    expect(scheduleNotification.mock.calls[0][0]).toBe('focus-1');
    expect(scheduleNotification.mock.calls[0][1]).toBeGreaterThan(0);

    await cancelBackgroundTimerNotification('focus-1');
    expect(cancelNotification).toHaveBeenCalledWith('focus-1');
  });
});
