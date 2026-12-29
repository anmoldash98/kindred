import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import type { AppTheme } from '@/theme/tokens';

const MARK_SOURCE = require('@/assets/images/kindred-mark.png');

interface KindredMarkProps {
  size?: number;
  theme: AppTheme;
  showWordmark?: boolean;
  wordmarkSize?: number;
  framed?: boolean;
}

export function KindredMark({
  size = 28,
  theme,
  showWordmark = false,
  wordmarkSize = 20,
  framed = false,
}: KindredMarkProps) {
  const icon = (
    <Image
      source={MARK_SOURCE}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessibilityElementsHidden
    />
  );

  if (framed) {
    const frameSize = Math.round(size * 1.42);
    const radius = Math.round(frameSize * 0.28);
    return (
      <View
        style={[
          styles.frame,
          theme.cardShadow,
          {
            width: frameSize,
            height: frameSize,
            borderRadius: radius,
            backgroundColor: theme.isDark ? theme.surfaceElevated : '#FFFFFF',
            borderColor: theme.border,
          },
        ]}
        accessibilityElementsHidden
      >
        {icon}
      </View>
    );
  }

  return (
    <View style={styles.lockup}>
      {icon}
      {showWordmark && (
        <Text
          style={[
            styles.wordmark,
            {
              color: theme.ink,
              fontSize: wordmarkSize,
              lineHeight: Math.round(wordmarkSize * 1.15),
            },
          ]}
        >
          Kindred
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  lockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  wordmark: {
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
