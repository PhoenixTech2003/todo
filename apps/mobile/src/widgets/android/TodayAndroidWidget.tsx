import {
  FlexWidget,
  OverlapWidget,
  SvgWidget,
  TextWidget,
} from 'react-native-android-widget'
import type { TodayWidgetProps } from '../agenda'

/** Native home-screen version of the Daily Overview card. */
export function TodayAndroidWidget(props: TodayWidgetProps) {
  'use no memo'
  // Android's widget serializer invokes this directly, outside React's renderer.
  // Compiler-generated hooks cannot run in a headless widget task.
  const c = props.colors
  const size = 76
  const radius = 32
  const circumference = 2 * Math.PI * radius
  const progress = props.total ? props.completed / props.total : 0
  const ring = `<svg xmlns="http://www.w3.org/2000/svg" width="76" height="76" viewBox="0 0 76 76"><circle cx="38" cy="38" r="32" fill="none" stroke="${c.track}" stroke-width="4"/>${progress > 0 ? `<circle cx="38" cy="38" r="32" fill="none" stroke="${c.primary}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${circumference}" stroke-dashoffset="${circumference * (1 - progress)}" transform="rotate(-90 38 38)"/>` : ''}</svg>`
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{
        uri: props.signedIn ? 'todo:///today' : 'todo:///sign-in',
      }}
      accessibilityLabel={
        props.signedIn
          ? `Daily overview. ${props.completed} of ${props.total} tasks complete. Open Today.`
          : 'Sign in to see your daily overview'
      }
      style={{
        width: 'match_parent',
        height: 'match_parent',
        backgroundColor: c.background,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: 24,
        padding: 12,
        justifyContent: 'center',
      }}
    >
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          width: 'match_parent',
        }}
      >
        <TextWidget
          text="DAILY OVERVIEW"
          style={{ fontSize: 10, fontWeight: '600', color: c.primary }}
        />
        <FlexWidget style={{ flex: 1, alignItems: 'flex-end' }}>
          <TextWidget
            text={props.dateLabel}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 10, color: c.muted }}
          />
        </FlexWidget>
      </FlexWidget>
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          marginVertical: 6,
        }}
      >
        <FlexWidget style={{ flex: 1, marginRight: 10 }}>
          <TextWidget
            text={props.signedIn ? props.headline : 'Your day, at a glance.'}
            maxLines={3}
            truncate="END"
            style={{ fontSize: 19, fontWeight: '500', color: c.foreground }}
          />
          {!props.signedIn && (
            <TextWidget
              text="Sign in to see your daily progress."
              maxLines={2}
              style={{ fontSize: 12, color: c.muted, marginTop: 8 }}
            />
          )}
        </FlexWidget>
        {props.signedIn && (
          <OverlapWidget style={{ width: size, height: size }}>
            <SvgWidget svg={ring} style={{ width: size, height: size }} />
            <FlexWidget
              style={{
                width: size,
                height: size,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <TextWidget
                text={`${props.percentage}%`}
                style={{ fontSize: 20, fontWeight: '600', color: c.foreground }}
              />
              <TextWidget
                text="DONE"
                style={{ fontSize: 8, color: c.muted, marginTop: 3 }}
              />
            </FlexWidget>
          </OverlapWidget>
        )}
      </FlexWidget>
      <FlexWidget
        style={{
          width: 'match_parent',
          borderTopWidth: 1,
          borderTopColor: c.border,
          paddingTop: 6,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <FlexWidget style={{ flex: 1 }}>
          <TextWidget
            text={
              props.signedIn
                ? `${props.remaining} to do · ${props.completed} complete`
                : ''
            }
            maxLines={1}
            truncate="END"
            style={{ fontSize: 11, color: c.muted }}
          />
        </FlexWidget>
        <TextWidget
          text={props.signedIn ? 'Plan your day ↗' : 'Sign in ↗'}
          clickAction="OPEN_URI"
          clickActionData={{ uri: props.planURL }}
          style={{
            fontSize: 12,
            fontWeight: '600',
            color: c.primary,
            paddingVertical: 4,
            marginLeft: 8,
          }}
        />
      </FlexWidget>
    </FlexWidget>
  )
}
