import { getPermissionsAsync, IosAuthorizationStatus } from 'expo-notifications';

import { getNotificationPermissionStatus } from '../notification-scheduler';

jest.mock('expo-notifications', () => ({
  ...jest.requireActual('expo-notifications'),
  getPermissionsAsync: jest.fn(),
}));

const mockedGetPermissionsAsync = getPermissionsAsync as jest.MockedFunction<
  typeof getPermissionsAsync
>;

describe('getNotificationPermissionStatus', () => {
  afterEach(() => {
    jest.useRealTimers();
    mockedGetPermissionsAsync.mockReset();
  });

  it('reports the status iOS returns', async () => {
    mockedGetPermissionsAsync.mockResolvedValue({
      status: 'granted',
      granted: true,
      canAskAgain: true,
      expires: 'never',
      ios: { status: IosAuthorizationStatus.AUTHORIZED },
    } as Awaited<ReturnType<typeof getPermissionsAsync>>);

    await expect(getNotificationPermissionStatus()).resolves.toBe('granted');
  });

  it('falls back to undetermined when iOS never answers', async () => {
    jest.useFakeTimers();
    mockedGetPermissionsAsync.mockReturnValue(new Promise(() => {}));

    const status = getNotificationPermissionStatus(3000);
    jest.advanceTimersByTime(3000);

    await expect(status).resolves.toBe('undetermined');
  });
});
