import { Image } from 'react-native'

export function Logo({ size = 48 }: { size?: number }) {
  return (
    <Image
      source={require('@/assets/images/icon.png')}
      accessibilityLabel="Todo"
      style={{ width: size, height: size, borderRadius: size * 0.23 }}
    />
  )
}
