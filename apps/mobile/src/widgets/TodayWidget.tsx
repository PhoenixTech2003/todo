import {
  Gauge,
  HStack,
  Link,
  RoundedRectangle,
  Spacer,
  Text,
  VStack,
  ZStack,
} from '@expo/ui/swift-ui'
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  lineLimit,
  padding,
  scaleEffect,
  strokeBorder,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers'
import { createWidget } from 'expo-widgets'
import type { WidgetEnvironment } from 'expo-widgets'
import type { TodayWidgetProps } from './agenda'

/** WidgetKit runs this function in isolation; all content arrives through props. */
const TodayWidget = (props: TodayWidgetProps, env: WidgetEnvironment) => {
  'widget'
  const c = props.colors
  const large = env.widgetFamily === 'systemLarge'
  return (
    <ZStack
      modifiers={[
        containerBackground(c.background, 'widget'),
        widgetURL(props.signedIn ? 'todo:///today' : 'todo:///sign-in'),
        frame({ maxWidth: 10000, maxHeight: 10000 }),
      ]}
    >
      <RoundedRectangle
        cornerRadius={24}
        modifiers={[
          strokeBorder({
            content: c.border,
            style: { lineWidth: 1 },
            shape: 'roundedRectangle',
            cornerRadius: 24,
          }),
        ]}
      />
      <VStack
        alignment="leading"
        spacing={large ? 12 : 8}
        modifiers={[padding({ all: large ? 20 : 14 })]}
      >
        <HStack>
          <Text
            modifiers={[
              font({ size: 10, weight: 'semibold' }),
              foregroundStyle(c.primary),
            ]}
          >
            DAILY OVERVIEW
          </Text>
          <Spacer />
          <Text
            modifiers={[
              font({ size: 10 }),
              foregroundStyle(c.muted),
              lineLimit(1),
            ]}
          >
            {props.dateLabel}
          </Text>
        </HStack>
        {large ? <Spacer /> : null}
        {props.signedIn ? (
          <HStack spacing={12}>
            <Text
              modifiers={[
                font({ size: large ? 26 : 18, weight: 'medium' }),
                foregroundStyle(c.foreground),
                lineLimit(3),
                frame({ maxWidth: 10000, alignment: 'leading' }),
              ]}
            >
              {props.headline}
            </Text>
            <Gauge
              value={props.total ? props.completed / props.total : 0}
              currentValueLabel={
                <Text
                  modifiers={[
                    font({ size: 13, weight: 'semibold' }),
                    foregroundStyle(c.foreground),
                  ]}
                >{`${props.percentage}%`}</Text>
              }
              modifiers={[
                gaugeStyle('circularCapacity'),
                tint(c.primary),
                scaleEffect(large ? 1.6 : 1.1),
                frame({ width: large ? 100 : 68, height: large ? 100 : 68 }),
              ]}
            >
              <Text>Daily completion</Text>
            </Gauge>
          </HStack>
        ) : (
          <VStack alignment="leading" spacing={8}>
            <Text
              modifiers={[
                font({ size: 22, weight: 'medium' }),
                foregroundStyle(c.foreground),
              ]}
            >
              Your day, at a glance.
            </Text>
            <Text modifiers={[font({ size: 13 }), foregroundStyle(c.muted)]}>
              Sign in to see your daily progress.
            </Text>
          </VStack>
        )}
        {large ? <Spacer /> : null}
        <RoundedRectangle
          modifiers={[frame({ height: 1 }), foregroundStyle(c.border)]}
        />
        <HStack spacing={8}>
          {props.signedIn ? (
            <Text
              modifiers={[
                font({ size: 11 }),
                foregroundStyle(c.muted),
                lineLimit(1),
              ]}
            >
              {`${props.remaining} to do · ${props.completed} complete`}
            </Text>
          ) : null}
          <Spacer />
          <Link destination={props.planURL}>
            <Text
              modifiers={[
                font({ size: 12, weight: 'semibold' }),
                foregroundStyle(c.primary),
                lineLimit(1),
              ]}
            >
              {props.signedIn ? 'Plan your day ↗' : 'Sign in ↗'}
            </Text>
          </Link>
        </HStack>
      </VStack>
    </ZStack>
  )
}

export default createWidget('TodayWidget', TodayWidget)
