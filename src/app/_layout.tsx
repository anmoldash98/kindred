import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';

import { useSplitLayout } from '@/hooks/use-split-layout';
import { setPendingScheduledMessageId } from '@/navigation/pending-scheduled-message';
import { setSelectedContactId } from '@/navigation/selected-person';
import { extractScheduledMessageNotificationData } from '@/services/notifications/notification-scheduler';
import '@/services/notifications/reminder-refresh';
import { ThemeProvider } from '@/theme/theme-provider';
import { useAppTheme } from '@/theme/use-app-theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 180, fade: true });

function RootNavigator() {
  const theme = useAppTheme();
  const { isSplit } = useSplitLayout();
  const isSplitRef = useRef(isSplit);
  const handledResponseIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    isSplitRef.current = isSplit;
  }, [isSplit]);

  useEffect(() => {
    const handleResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const responseId = response.notification.request.identifier;
      if (handledResponseIdsRef.current.has(responseId)) return;
      const payload = extractScheduledMessageNotificationData(
        response.notification.request.content.data,
      );
      if (!payload) return;
      handledResponseIdsRef.current.add(responseId);
      setSelectedContactId(payload.contactId);
      setPendingScheduledMessageId(payload.scheduledMessageId);
      if (!isSplitRef.current) {
        router.push({
          pathname: '/person/[contactId]',
          params: { contactId: payload.contactId },
        });
      }
      try {
        Notifications.clearLastNotificationResponse();
      } catch {
        // Ignore on platforms where clearing the response is unsupported.
      }
    };

    try {
      handleResponse(Notifications.getLastNotificationResponse());
    } catch {
      // Ignore if unavailable on web/unsupported environments.
    }

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => {
      subscription.remove();
    };
  }, []);

  return (
    <>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <RootNavigator />
    </ThemeProvider>
  );
}
