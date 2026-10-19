import { View, useWindowDimensions } from 'react-native'
import type { ReactNode } from 'react'
import { TONES } from '@todo/backend/convex/wrapped/cards'
import type { Card } from '@todo/backend/convex/wrapped/cards'
import { Text } from '@/components/typography'

/** Shades of the card's own ink, strongest first, for parts of a whole. */
const SHADES = [1, 0.62, 0.38, 0.22, 0.13, 0.08]
const LEVELS = [0.12, 0.34, 0.56, 0.78, 1]
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
/** Side padding of a card, which the heatmap's cells are sized against. */
export const CARD_PADDING = 24

/** One page of the story, drawn in its tone's ink. */
export function StoryCard({ card }: { card: Card }) {
  const { width, height } = useWindowDimensions()
  const ink = TONES[card.tone].foreground
  const color = { color: ink }
  const title = (text: string) => (
    <Text
      className="font-sans-bold"
      style={[color, { fontSize: 34, lineHeight: 36, letterSpacing: -1.4 }]}
    >
      {text}
    </Text>
  )
  const line = (text?: string) =>
    text ? (
      <Text style={[color, { fontSize: 17, lineHeight: 23, opacity: 0.82 }]}>
        {text}
      </Text>
    ) : null

  switch (card.kind) {
    case 'intro':
      return (
        <Body>
          <Text
            className="font-sans-bold"
            style={[color, { fontSize: 64, lineHeight: 62, letterSpacing: -3.4 }]}
          >
            {card.title}
          </Text>
          {line(card.line)}
        </Body>
      )
    case 'stat': {
      // The numeral is the card: as large as the page allows.
      const size = Math.min(
        height * 0.24,
        (width - CARD_PADDING * 2) / Math.max(1.6, card.value.length * 0.74),
      )
      return (
        <Body>
          <Text
            className="font-sans-bold"
            adjustsFontSizeToFit
            numberOfLines={1}
            style={[
              color,
              {
                fontSize: size,
                lineHeight: size * 1.02,
                letterSpacing: -size * 0.065,
                marginLeft: -size * 0.04,
                fontVariant: ['tabular-nums'],
              },
            ]}
          >
            {card.value}
          </Text>
          <Text
            className="font-sans-bold"
            style={[color, { fontSize: 26, lineHeight: 30, letterSpacing: -0.6 }]}
          >
            {card.label}
          </Text>
          {line(card.line)}
        </Body>
      )
    }
    case 'bars': {
      const max = Math.max(1, ...card.bars.map((b) => b.value))
      return (
        <Body>
          {title(card.title)}
          <View>
            <View
              className="flex-row items-end"
              style={{ height: height * 0.26, gap: 3 }}
            >
              {card.bars.map((bar, i) => (
                <View
                  key={i}
                  className="flex-1"
                  style={{
                    height: `${Math.max(2, (bar.value / max) * 100)}%`,
                    backgroundColor: ink,
                    opacity: i === card.peak ? 1 : 0.3,
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                  }}
                />
              ))}
            </View>
            {/* Labels sit under their bars but may be wider than them. */}
            <View style={{ height: 22 }}>
              {card.bars.map((bar, i) =>
                bar.label ? (
                  <Text
                    key={i}
                    numberOfLines={1}
                    className="absolute font-sans-semibold text-center"
                    style={[
                      color,
                      {
                        top: 6,
                        width: 64,
                        marginLeft: -32,
                        left: `${((i + 0.5) / card.bars.length) * 100}%`,
                        fontSize: 11,
                        opacity: 0.75,
                      },
                    ]}
                  >
                    {bar.label}
                  </Text>
                ) : null,
              )}
            </View>
          </View>
          {line(card.line)}
        </Body>
      )
    }
    case 'split': {
      const total = card.parts.reduce((sum, p) => sum + p.value, 0) || 1
      return (
        <Body>
          {title(card.title)}
          <View className="h-14 flex-row overflow-hidden rounded-full">
            {card.parts.map((part, i) => (
              <View
                key={part.label}
                style={{
                  width: `${(part.value / total) * 100}%`,
                  backgroundColor: ink,
                  opacity: SHADES[i],
                }}
              />
            ))}
          </View>
          <View style={{ gap: 8 }}>
            {card.parts.map((part, i) => (
              <View key={part.label} className="flex-row items-center" style={{ gap: 12 }}>
                <View
                  className="size-3 rounded-full"
                  style={{ backgroundColor: ink, opacity: SHADES[i] }}
                />
                <Text className="flex-1 font-sans-medium" style={[color, { fontSize: 17 }]}>
                  {part.label}
                </Text>
                <Text className="font-sans-bold" style={[color, { fontSize: 17 }]}>
                  {part.value}
                </Text>
                <Text style={[color, { fontSize: 17, width: 48, textAlign: 'right', opacity: 0.7 }]}>
                  {Math.round((part.value / total) * 100)}%
                </Text>
              </View>
            ))}
          </View>
          {line(card.line)}
        </Body>
      )
    }
    case 'rank':
      return (
        <Body>
          {title(card.title)}
          <View style={{ gap: 16 }}>
            {card.rows.map((row, i) => (
              <View key={i} style={{ gap: 5 }}>
                <Text
                  numberOfLines={1}
                  className="font-sans-bold"
                  style={[color, { fontSize: 20, letterSpacing: -0.3 }]}
                >
                  {row.title}
                </Text>
                <Text style={[color, { fontSize: 15, opacity: 0.75 }]}>{row.detail}</Text>
                {row.ratio !== undefined && (
                  <View className="h-1.5 overflow-hidden rounded-full">
                    <View
                      className="absolute inset-0"
                      style={{ backgroundColor: ink, opacity: 0.2 }}
                    />
                    <View
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, row.ratio * 100)}%`,
                        backgroundColor: ink,
                      }}
                    />
                  </View>
                )}
              </View>
            ))}
          </View>
          {line(card.line)}
        </Body>
      )
    case 'heatmap': {
      const gap = 6
      const cell = Math.min(
        card.days.length <= 7 ? 46 : 40,
        (width - CARD_PADDING * 2 - gap * 6) / 7,
      )
      const cells = [
        ...Array.from({ length: card.offset }, () => null),
        ...card.days,
      ]
      return (
        <Body>
          {title(card.title)}
          <View className="flex-row flex-wrap" style={{ gap, width: cell * 7 + gap * 6 }}>
            {WEEK.map((day, i) => (
              <Text
                key={`d${i}`}
                className="font-sans-semibold text-center"
                style={[color, { width: cell, fontSize: 11, opacity: 0.7 }]}
              >
                {day}
              </Text>
            ))}
            {cells.map((day, i) => (
              <View
                key={day?.date ?? `blank-${i}`}
                accessibilityLabel={day ? `${day.date}: ${day.count}` : undefined}
                style={{
                  width: cell,
                  height: cell,
                  borderRadius: card.days.length <= 7 ? 10 : 6,
                  backgroundColor: day ? ink : 'transparent',
                  opacity: day ? LEVELS[day.level] : 0,
                }}
              />
            ))}
          </View>
          {line(card.line)}
        </Body>
      )
    }
    case 'persona':
      return (
        <Body>
          <Text style={{ fontSize: 112, lineHeight: 128 }}>{card.badge}</Text>
          <Text
            className="font-sans-bold"
            style={[color, { fontSize: 58, lineHeight: 58, letterSpacing: -3 }]}
          >
            {card.title}
          </Text>
          {line(card.line)}
        </Body>
      )
    case 'summary':
      return (
        <Body>
          {title(card.title)}
          <View>
            {card.rows.map((row) => (
              <View
                key={row.label}
                className="flex-row items-baseline justify-between py-3"
                style={{ borderTopWidth: 1, borderColor: `${ink}33`, gap: 16 }}
              >
                <Text style={[color, { fontSize: 17, opacity: 0.75 }]}>{row.label}</Text>
                <Text
                  className="font-sans-bold shrink text-right"
                  style={[color, { fontSize: 20, letterSpacing: -0.2 }]}
                >
                  {row.value}
                </Text>
              </View>
            ))}
          </View>
        </Body>
      )
  }
}

function Body({ children }: { children: ReactNode }) {
  return (
    <View className="flex-1 justify-end" style={{ gap: 20 }}>
      {children}
    </View>
  )
}
