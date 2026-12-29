import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';

import {
  loadThemePreference,
  saveThemePreference,
  type ThemePreference,
} from '@/database/theme-preference-repository';
import { DARK_THEME, LIGHT_THEME, type AppTheme } from '@/theme/tokens';

interface ThemeContextValue {
  theme: AppTheme;
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function applyNativeColorScheme(preference: ThemePreference): void {
  if (Platform.OS === 'web') return;
  try {
    Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
  } catch {
    // Ignore on environments where setColorScheme is unavailable.
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    void loadThemePreference()
      .then((saved) => {
        setPreferenceState(saved);
        applyNativeColorScheme(saved);
      })
      .catch(() => {});
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    applyNativeColorScheme(next);
    void saveThemePreference(next).catch(() => {});
  }, []);

  const theme = useMemo(() => {
    const isDark = preference === 'dark' || (preference === 'system' && systemScheme === 'dark');
    return isDark ? DARK_THEME : LIGHT_THEME;
  }, [preference, systemScheme]);

  const value = useMemo(
    () => ({ theme, preference, setPreference }),
    [preference, setPreference, theme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeContext(): ThemeContextValue {
  const context = useContext(ThemeContext);
  const systemScheme = useColorScheme();
  if (!context) {
    return {
      theme: systemScheme === 'dark' ? DARK_THEME : LIGHT_THEME,
      preference: 'system',
      setPreference: () => {},
    };
  }
  return context;
}
