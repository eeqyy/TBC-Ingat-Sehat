import type * as NotificationsModule from 'expo-notifications';
import type { TreatmentSchedule } from '@ingat-obat/shared';
import {
  buildUpcomingNotificationPlan,
  type PlannedNotification,
  type PlannedNotificationStage,
} from './notification-planner';

export {
  buildUpcomingNotificationPlan,
  type PlannedNotification,
  type PlannedNotificationStage,
};

export const PATIENT_REMINDER_CHANNEL_ID = 'ingat-obat-reminders';

export interface NotificationSyncResult {
  permissionGranted: boolean;
  scheduledCount: number;
}

export interface NotificationTapPayload {
  scheduleId?: string;
  logDate?: string;
  scheduledTime?: string;
  stage?: PlannedNotificationStage;
}

type NotificationsNamespace = typeof NotificationsModule;

let foregroundHandlerConfigured = false;

function getNotificationsModule(): NotificationsNamespace | null {
  try {
    // Lazy require keeps pure Node unit tests free from React Native runtime globals.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as NotificationsNamespace;
  } catch {
    return null;
  }
}

/** Ensures foreground notifications display banner, list entry, and gentle sound. */
export function ensureForegroundNotificationHandler(): void {
  if (foregroundHandlerConfigured) {
    return;
  }
  const Notifications = getNotificationsModule();
  if (!Notifications) {
    return;
  }

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  foregroundHandlerConfigured = true;
}

/** Ensures Android high-importance notification channel and user permission exist. */
export async function ensureNotificationPermissionsAsync(): Promise<boolean> {
  const Notifications = getNotificationsModule();
  if (!Notifications) {
    return false;
  }

  ensureForegroundNotificationHandler();

  try {
    await Notifications.setNotificationChannelAsync(
      PATIENT_REMINDER_CHANNEL_ID,
      {
        name: 'Pengingat Minum Obat TBC',
        description:
          'Notifikasi jadwal minum obat harian menit ke-0 dan pengingat lembut menit ke-15.',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 150, 250],
        enableVibrate: true,
        sound: 'default',
      },
    );
  } catch {
    // Channel creation is Android-only; ignore safely on other platforms.
  }

  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) {
    return true;
  }

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

/** Cancels prior scheduled reminders and schedules the next 7 days (0 and 15 minute cues). */
export async function syncScheduleNotifications(
  schedule: TreatmentSchedule | null,
  daysAhead: number = 7,
): Promise<NotificationSyncResult> {
  const Notifications = getNotificationsModule();
  if (!Notifications) {
    return { permissionGranted: false, scheduledCount: 0 };
  }

  const permissionGranted = await ensureNotificationPermissionsAsync();
  await Notifications.cancelAllScheduledNotificationsAsync();

  if (!permissionGranted || !schedule || !schedule.is_active) {
    return { permissionGranted, scheduledCount: 0 };
  }

  const plan = buildUpcomingNotificationPlan(schedule, new Date(), daysAhead);
  let scheduledCount = 0;

  for (const item of plan) {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: item.title,
          body: item.body,
          sound: 'default',
          data: {
            scheduleId: item.scheduleId,
            logDate: item.logDate,
            scheduledTime: item.scheduledTime,
            stage: item.stage,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: item.triggerDate,
          channelId: PATIENT_REMINDER_CHANNEL_ID,
          delivery: 'alarmClock',
        },
      });
      scheduledCount += 1;
    } catch {
      // Best-effort per slot so one OS rejection does not abort remaining reminders.
    }
  }

  return { permissionGranted, scheduledCount };
}

/** Subscribes to notification taps and passes structured reminder payload to the callback. */
export function registerNotificationTapListener(
  onTap: (payload: NotificationTapPayload) => void,
): () => void {
  const Notifications = getNotificationsModule();
  if (!Notifications) {
    return () => {};
  }

  ensureForegroundNotificationHandler();

  const subscription = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      const rawData = response.notification.request.content.data as
        | Record<string, unknown>
        | undefined;
      onTap({
        scheduleId:
          typeof rawData?.scheduleId === 'string'
            ? rawData.scheduleId
            : undefined,
        logDate:
          typeof rawData?.logDate === 'string' ? rawData.logDate : undefined,
        scheduledTime:
          typeof rawData?.scheduledTime === 'string'
            ? rawData.scheduledTime
            : undefined,
        stage:
          rawData?.stage === 'minute_0' || rawData?.stage === 'minute_15'
            ? rawData.stage
            : undefined,
      });
    },
  );

  return () => {
    subscription.remove();
  };
}
