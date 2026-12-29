import { Circle, HStack, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { UpcomingWidgetProps } from '@/domain/widgets/widget-timeline';

// Everything the widget uses has to live inside this function: widgets run in an isolated
// runtime that only receives the function body, props and environment.
const UpcomingDatesWidget = (props: UpcomingWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const family = environment.widgetFamily ?? 'systemMedium';
  const palette = dark
    ? {
        background: '#141210',
        ink: '#F5F1EA',
        secondary: '#BDB5AA',
        muted: '#8E867B',
        birthday: { solid: '#87AEFA', soft: '#1C2538' },
        anniversary: { solid: '#F59396', soft: '#331D1E' },
        custom: { solid: '#F0BC6B', soft: '#302415' },
      }
    : {
        background: '#F9F6F0',
        ink: '#181614',
        secondary: '#57514A',
        muted: '#827A70',
        birthday: { solid: '#1B4FD8', soft: '#EAEFF9' },
        anniversary: { solid: '#C42F35', soft: '#FBECEC' },
        custom: { solid: '#A36008', soft: '#FAF2E2' },
      };
  const accentFor = (type: string) =>
    type === 'birthday'
      ? palette.birthday
      : type === 'anniversary'
        ? palette.anniversary
        : palette.custom;
  const items = props.items ?? [];
  const first = items[0];

  if (family === 'accessoryInline') {
    return (
      <Text>{first ? `${first.name} · ${first.countdown}` : 'Kindred · No upcoming dates'}</Text>
    );
  }

  if (family === 'accessoryRectangular') {
    const rows = items.slice(0, 2);
    return (
      <VStack alignment="leading" spacing={2}>
        {rows.length === 0 ? (
          <Text modifiers={[font({ size: 13, weight: 'semibold' })]}>No upcoming dates</Text>
        ) : (
          rows.map((item) => (
            <HStack key={item.id} spacing={4}>
              <Text modifiers={[font({ size: 13, weight: 'semibold' }), lineLimit(1)]}>
                {item.name}
              </Text>
              <Spacer />
              <Text modifiers={[font({ size: 12 })]}>{item.countdown}</Text>
            </HStack>
          ))
        )}
      </VStack>
    );
  }

  const background = containerBackground(palette.background, 'widget');

  if (items.length === 0 || !first) {
    return (
      <VStack alignment="leading" spacing={4} modifiers={[padding({ all: 4 }), background]}>
        <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(palette.muted)]}>
          KINDRED
        </Text>
        <Spacer />
        <Text
          modifiers={[
            font({ size: 17, weight: 'semibold', design: 'serif' }),
            foregroundStyle(palette.ink),
          ]}
        >
          Nothing coming up
        </Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(palette.secondary)]}>
          Add birthdays to your contacts and they will show up here.
        </Text>
      </VStack>
    );
  }

  if (family === 'systemSmall') {
    const accent = accentFor(first.type);
    return (
      <VStack alignment="leading" spacing={2} modifiers={[background]}>
        <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(palette.muted)]}>
          NEXT UP
        </Text>
        <Spacer />
        <Text
          modifiers={[
            font({ size: 30, weight: 'bold', design: 'serif' }),
            foregroundStyle(accent.solid),
            lineLimit(1),
          ]}
        >
          {first.countdown}
        </Text>
        <Text
          modifiers={[
            font({ size: 17, weight: 'semibold' }),
            foregroundStyle(palette.ink),
            lineLimit(2),
          ]}
        >
          {first.name}
        </Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(palette.secondary), lineLimit(1)]}>
          {first.label}
        </Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(palette.muted), lineLimit(1)]}>
          {first.dateText}
        </Text>
      </VStack>
    );
  }

  const rowCount = family === 'systemLarge' ? 7 : 3;
  const rows = items.slice(0, rowCount);
  return (
    <VStack
      alignment="leading"
      spacing={family === 'systemLarge' ? 12 : 8}
      modifiers={[background]}
    >
      <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(palette.muted)]}>
        COMING UP
      </Text>
      {rows.map((item) => {
        const accent = accentFor(item.type);
        return (
          <HStack key={item.id} spacing={10}>
            <ZStack modifiers={[frame({ width: 32, height: 32 })]}>
              <Circle modifiers={[foregroundStyle(accent.soft)]} />
              <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(accent.solid)]}>
                {item.initials}
              </Text>
            </ZStack>
            <VStack alignment="leading" spacing={0}>
              <Text
                modifiers={[
                  font({ size: 15, weight: 'semibold' }),
                  foregroundStyle(palette.ink),
                  lineLimit(1),
                ]}
              >
                {item.name}
              </Text>
              <Text
                modifiers={[font({ size: 12 }), foregroundStyle(palette.secondary), lineLimit(1)]}
              >
                {item.label} · {item.dateText}
              </Text>
            </VStack>
            <Spacer />
            <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(accent.solid)]}>
              {item.countdown}
            </Text>
          </HStack>
        );
      })}
      <Spacer />
    </VStack>
  );
};

export default createWidget<UpcomingWidgetProps>('UpcomingDates', UpcomingDatesWidget, {
  items: [],
});
