import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import type { AppTheme } from '@/theme/tokens';

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toLocaleUpperCase();
}

interface AvatarProps {
  name: string;
  uri?: string;
  size: number;
  theme: AppTheme;
  highlightColor?: string;
}

export function Avatar({ name, uri, size, theme, highlightColor }: AvatarProps) {
  const radius = size / 2;
  const ringPadding = highlightColor ? 2.5 : 0;
  const innerSize = size - ringPadding * 2;
  const innerRadius = innerSize / 2;
  const fontSize = Math.max(12, Math.round(innerSize * 0.34));

  const content = uri ? (
    <Image
      source={{ uri }}
      style={{ width: innerSize, height: innerSize, borderRadius: innerRadius }}
      accessibilityLabel={`${name} contact photo`}
    />
  ) : (
    <View
      style={[
        styles.fallback,
        {
          width: innerSize,
          height: innerSize,
          borderRadius: innerRadius,
          backgroundColor: theme.surfaceSubtle,
          borderColor: theme.border,
        },
      ]}
      accessibilityElementsHidden
    >
      <Text style={[styles.initials, { color: theme.ink, fontSize }]}>{getInitials(name)}</Text>
    </View>
  );

  if (!highlightColor) {
    return content;
  }

  return (
    <View
      style={[
        styles.ring,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderColor: highlightColor,
        },
      ]}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  initials: {
    fontWeight: '600',
    letterSpacing: -0.2,
  },
});
