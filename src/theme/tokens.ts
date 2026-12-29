import { Platform, type ViewStyle } from 'react-native';

import type { UpcomingContactDate } from '@/domain/dates/upcoming';

/**
 * Editorial Warm Paper & Ink palette harmonized with the print-graded Kindred mark.
 */
export const BRAND = {
  cobalt: '#1B4FD8',
  coral: '#D93D42',
  amber: '#C97A10',
  ink: '#181614',
} as const;

export const DISPLAY_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
});

export interface AccentSet {
  solid: string;
  soft: string;
  border: string;
  ink: string;
  onSolid: string;
}

export interface AppTheme {
  isDark: boolean;
  background: string;
  surface: string;
  surfaceSubtle: string;
  surfaceElevated: string;
  border: string;
  divider: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  placeholder: string;
  switchTrackOff: string;
  cta: {
    solid: string;
    onSolid: string;
  };
  cobalt: AccentSet;
  coral: AccentSet;
  amber: AccentSet;
  indigo: AccentSet;
  success: {
    solid: string;
    soft: string;
    ink: string;
  };
  danger: {
    solid: string;
    soft: string;
    ink: string;
  };
  cardShadow: ViewStyle;
}

const LIGHT_CARD_SHADOW: ViewStyle = Platform.select<ViewStyle>({
  ios: {
    shadowColor: '#2A2118',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
  },
  android: {
    elevation: 1,
  },
  default: {},
});

const DARK_CARD_SHADOW: ViewStyle = Platform.select<ViewStyle>({
  ios: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
  },
  android: {
    elevation: 3,
  },
  default: {},
});

export const LIGHT_THEME: AppTheme = {
  isDark: false,
  background: '#F9F6F0',
  surface: '#FFFDF9',
  surfaceSubtle: '#EFEAE0',
  surfaceElevated: '#FFFDF9',
  border: '#E5DDD0',
  divider: '#EAE3D7',
  ink: '#181614',
  inkSecondary: '#57514A',
  inkMuted: '#827A70',
  placeholder: '#A39B90',
  switchTrackOff: '#DDD5C7',
  cta: {
    solid: '#181614',
    onSolid: '#FFFDF9',
  },
  cobalt: {
    solid: '#1B4FD8',
    soft: '#EAEFF9',
    border: '#CFDDF5',
    ink: '#1B4FD8',
    onSolid: '#FFFFFF',
  },
  coral: {
    solid: '#D93D42',
    soft: '#FBECEC',
    border: '#F1CFCF',
    ink: '#C42F35',
    onSolid: '#FFFFFF',
  },
  amber: {
    solid: '#C97A10',
    soft: '#FAF2E2',
    border: '#EAD7B0',
    ink: '#A36008',
    onSolid: '#FFFFFF',
  },
  indigo: {
    solid: '#181614',
    soft: '#EFEAE0',
    border: '#E2D9CB',
    ink: '#181614',
    onSolid: '#FFFDF9',
  },
  success: {
    solid: '#237A57',
    soft: '#E8F3EE',
    ink: '#1D684A',
  },
  danger: {
    solid: '#C4312B',
    soft: '#FBECEB',
    ink: '#B32620',
  },
  cardShadow: LIGHT_CARD_SHADOW,
};

export const DARK_THEME: AppTheme = {
  isDark: true,
  background: '#141210',
  surface: '#1E1B18',
  surfaceSubtle: '#282420',
  surfaceElevated: '#24201C',
  border: '#342E28',
  divider: '#2E2924',
  ink: '#F5F1EA',
  inkSecondary: '#BDB5AA',
  inkMuted: '#8E867B',
  placeholder: '#6E675E',
  switchTrackOff: '#3A342E',
  cta: {
    solid: '#F5F1EA',
    onSolid: '#141210',
  },
  cobalt: {
    solid: '#4F7DF0',
    soft: '#1C2538',
    border: '#2D3E5E',
    ink: '#87AEFA',
    onSolid: '#FFFFFF',
  },
  coral: {
    solid: '#E55B60',
    soft: '#331D1E',
    border: '#542B2D',
    ink: '#F59396',
    onSolid: '#FFFFFF',
  },
  amber: {
    solid: '#E09B34',
    soft: '#302415',
    border: '#523D1F',
    ink: '#F0BC6B',
    onSolid: '#141210',
  },
  indigo: {
    solid: '#F5F1EA',
    soft: '#282420',
    border: '#3B352F',
    ink: '#F5F1EA',
    onSolid: '#141210',
  },
  success: {
    solid: '#39A67A',
    soft: '#172E25',
    ink: '#7AD1AC',
  },
  danger: {
    solid: '#E8615B',
    soft: '#361C1B',
    ink: '#F79A96',
  },
  cardShadow: DARK_CARD_SHADOW,
};

export function getEventAccent(type: UpcomingContactDate['type'], theme: AppTheme): AccentSet {
  if (type === 'birthday') return theme.cobalt;
  if (type === 'anniversary') return theme.coral;
  return theme.amber;
}
