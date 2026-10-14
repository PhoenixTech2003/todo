import { Text as NativeText, TextInput as NativeTextInput } from 'react-native'
import type { ComponentProps, ComponentPropsWithRef } from 'react'
import { cn } from '@/lib/cn'

/** Explicit font families keep Inter's weights consistent on iOS and Android. */
export function Text({
  className,
  ...props
}: ComponentProps<typeof NativeText>) {
  return <NativeText {...props} className={cn('font-sans', className)} />
}

export function TextInput({
  className,
  ...props
}: ComponentPropsWithRef<typeof NativeTextInput>) {
  return <NativeTextInput {...props} className={cn('font-sans', className)} />
}
