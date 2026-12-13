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
let notificationsOverride: NotificationsNamespace | null = null;
let syncQueue: Promise<unknown> = Promise.resolve();
let latestSyncGeneration = 0;
const handledNotificationResponseIds = new Set<string>();

/** @internal Test-only hook to inject a mock expo-notifications module in Node unit tests. */
export function __setNotificationsModuleForTest(
  mockModule: NotificationsNamespace | null,
): void {
  notificationsOverride = mockModule;
  foregroundHandlerConfigured = false;
  handledNotificationResponseIds.clear();
}

function getNotificationsModule(): NotificationsNamespace | null {
  if (notificationsOverride) {
    return notificationsOverride;
  }
  try {
    // Lazy require keeps pure Node unit tests free from React Native runtime globals.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as NotificationsNamespace;
  } catch {
    return null;
  }
}

function extractTapPayload(
  response: NotificationsModule.NotificationResponse,
): NotificationTapPayload {
  const rawData = response.notification.request.content.data as
    | Record<string, unknown>
    | undefined;
  return {
    scheduleId:
      typeof rawData?.scheduleId === 'string' ? rawData.scheduleId : undefined,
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
  };
}

function getResponseDedupeKey(
  response: NotificationsModule.NotificationResponse,
): string | null {
  const reqId = response.notification?.request?.identifier;
  if (typeof reqId === 'string' && reqId.length > 0) {
    return `${reqId}:${response.actionIdentifier ?? ''}`;
  }
  return null;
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
export function syncScheduleNotifications(
  schedule: TreatmentSchedule | null,
  daysAhead: number = 7,
): Promise<NotificationSyncResult> {
  const generation = ++latestSyncGeneration;

  const run = async (): Promise<NotificationSyncResult> => {
    const Notifications = getNotificationsModule();
    if (!Notifications) {
      return { permissionGranted: false, scheduledCount: 0 };
    }

    if (generation !== latestSyncGeneration) {
      return { permissionGranted: false, scheduledCount: 0 };
    }

    const permissionGranted = await ensureNotificationPermissionsAsync();
    if (generation !== latestSyncGeneration) {
      return { permissionGranted, scheduledCount: 0 };
    }

    await Notifications.cancelAllScheduledNotificationsAsync();
    if (generation !== latestSyncGeneration) {
      return { permissionGranted, scheduledCount: 0 };
    }

    if (!permissionGranted || !schedule || !schedule.is_active) {
      return { permissionGranted, scheduledCount: 0 };
    }

    const plan = buildUpcomingNotificationPlan(schedule, new Date(), daysAhead);
    let scheduledCount = 0;

    for (const item of plan) {
      if (generation !== latestSyncGeneration) {
        break;
      }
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
  };

  const task = syncQueue.then(run, run);
  syncQueue = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

/** Subscribes to notification taps and checks cold-start responses for reminder payloads. */
export function registerNotificationTapListener(
  onTap: (payload: NotificationTapPayload) => void,
): () => void {
  const Notifications = getNotificationsModule();
  if (!Notifications) {
    return () => {};
  }

  ensureForegroundNotificationHandler();

  let isRemoved = false;

  const dispatchResponse = (
    response: NotificationsModule.NotificationResponse | null | undefined,
  ) => {
    if (isRemoved || !response) {
      return;
    }
    const dedupeKey = getResponseDedupeKey(response);
    if (dedupeKey) {
      if (handledNotificationResponseIds.has(dedupeKey)) {
        return;
      }
      handledNotificationResponseIds.add(dedupeKey);
    }
    onTap(extractTapPayload(response));
  };

  const subscription = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      dispatchResponse(response);
    },
  );

  const getLastResponse = Notifications.getLastNotificationResponseAsync;
  if (typeof getLastResponse === 'function') {
    void Promise.resolve(getLastResponse())
      .then((lastResponse) => {
        dispatchResponse(lastResponse);
      })
      .catch(() => {
        // Best-effort cold-start tap check.
      });
  }

  return () => {
    isRemoved = true;
    subscription.remove();
  };
}
