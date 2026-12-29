import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { AppTheme } from '@/theme/tokens';

interface SectionHeaderProps {
  title: string;
  theme: AppTheme;
  count?: number;
  compact?: boolean;
  rightAction?: ReactNode;
}

export function SectionHeader({
  title,
  theme,
  count,
  compact = false,
  rightAction,
}: SectionHeaderProps) {
  return (
    <View style={[styles.row, compact && styles.rowCompact]}>
      <View style={styles.left}>
        <Text style={[styles.label, { color: theme.inkMuted }]}>{title.toUpperCase()}</Text>
        {count !== undefined && count > 0 && (
          <Text style={[styles.count, { color: theme.inkMuted }]}>{count}</Text>
        )}
      </View>
      {rightAction}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  rowCompact: {
    marginTop: 24,
    marginBottom: 8,
    marginHorizontal: 2,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  count: {
    fontSize: 12,
    fontWeight: '500',
  },
});
