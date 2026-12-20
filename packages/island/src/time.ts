export type Period = 'morning' | 'afternoon' | 'evening' | 'night'

export function islandTime(now: Date) {
  const hour = now.getHours()
  const minute = now.getMinutes()
  const period: Period =
    hour < 5 || hour >= 20 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
  return {
    period,
    daylight: period === 'morning' || period === 'afternoon',
    hourAngle: (((hour % 12) + minute / 60) * Math.PI) / 6,
    minuteAngle: (minute * Math.PI) / 30,
    label: now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
  }
}

export type IslandTime = ReturnType<typeof islandTime>
