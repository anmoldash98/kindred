import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';

export const SUPPORT_EMAIL = 'support@dashfortech.com';

export type SupportTopic = 'feature_request' | 'bug_report';

export interface SupportDiagnostics {
  appVersion: string;
  platformLabel: string;
}

export function getSupportDiagnostics(): SupportDiagnostics {
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const osName = Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Web';
  const osVersion = Platform.Version ? ` ${String(Platform.Version)}` : '';
  return {
    appVersion,
    platformLabel: `${osName}${osVersion}`,
  };
}

export function buildSupportMailtoUrl(
  topic: SupportTopic,
  diagnostics: SupportDiagnostics = getSupportDiagnostics(),
): string {
  const footer = `---\nKindred ${diagnostics.appVersion} · ${diagnostics.platformLabel}`;

  const subject = topic === 'feature_request' ? 'Kindred Feature Request' : 'Kindred Bug Report';
  const body =
    topic === 'feature_request'
      ? `Hi Anmol,\n\nHere's an idea for Kindred:\n\n\n${footer}`
      : `Hi Anmol,\n\nWhat happened:\n\n\nSteps to reproduce (optional):\n\n\n${footer}`;

  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export async function openSupportEmail(topic: SupportTopic): Promise<'opened' | 'unavailable'> {
  const url = buildSupportMailtoUrl(topic);
  try {
    if (!(await Linking.canOpenURL(url))) {
      return 'unavailable';
    }
    await Linking.openURL(url);
    return 'opened';
  } catch {
    return 'unavailable';
  }
}
