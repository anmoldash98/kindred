import { useThemeContext } from '@/theme/theme-provider';
import type { AppTheme } from '@/theme/tokens';

export function useAppTheme(): AppTheme {
  return useThemeContext().theme;
}

export function useThemePreference() {
  const { preference, setPreference } = useThemeContext();
  return { preference, setPreference };
}
