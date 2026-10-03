import Svg, { Polygon } from 'react-native-svg'

/** The mark's own colours, used for brand surfaces in both themes. */
export const BRAND_INK = '#191919'
export const BRAND_TERRA = '#C44927'

/** The web app's mark: a T split on the diagonal, white over terracotta. */
export function Logo({
  size = 48,
  top = '#FFFFFF',
  bottom = BRAND_TERRA,
}: {
  size?: number
  /** Colour of the upper-left half; use ink on light backgrounds. */
  top?: string
  bottom?: string
}) {
  return (
    <Svg width={size * (393 / 429)} height={size} viewBox="0 0 393 429">
      <Polygon points="0,0 390.8,0 129,238 129,122 0,122" fill={top} />
      <Polygon
        points="390.8,0 393,0 393,122 264,122 264,429 129,429 129,238"
        fill={bottom}
      />
    </Svg>
  )
}
