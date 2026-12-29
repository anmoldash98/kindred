import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PersonDetail } from '@/components/person/person-detail';
import { useSplitLayout } from '@/hooks/use-split-layout';
import { getSelectedContactId, setSelectedContactId } from '@/navigation/selected-person';
import { useAppTheme } from '@/theme/use-app-theme';

export default function PersonDetailScreen() {
  const theme = useAppTheme();
  const { contactId } = useLocalSearchParams<{ contactId: string }>();
  const { isSplit } = useSplitLayout();
  const handingOffToSplitRef = useRef(false);

  // When the window becomes wide (for example an iPhone Duo being unfolded), the home screen
  // shows this person beside the list, so hand the selection over and return to it.
  useEffect(() => {
    if (!isSplit || !contactId || handingOffToSplitRef.current) return;
    handingOffToSplitRef.current = true;
    setSelectedContactId(contactId);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, [contactId, isSplit]);

  // Leaving normally (back button or swipe) clears the selection, so a later unfold shows the
  // list without reopening someone viewed earlier.
  useEffect(() => {
    const handingOffToSplit = handingOffToSplitRef;
    return () => {
      if (!handingOffToSplit.current && getSelectedContactId() === contactId) {
        setSelectedContactId(undefined);
      }
    };
  }, [contactId]);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      {contactId ? (
        <PersonDetail
          key={contactId}
          contactId={contactId}
          variant="screen"
          onBack={() => router.back()}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
