import { requireNativeModule } from 'expo'

export type NativeVideoOverlay = {
  text: string
  imageUri: string
  fontName: string
  textColor: string
  accentColor: string
  startAt: number
  endAt: number
  animation: string
  boxed: boolean
  uppercase: boolean
  layout: 'overlay' | 'sticker' | 'end-credit'
  x: number
  y: number
  scale: number
  rotation: number
  zIndex: number
  fontSize: number
  alignment: 'left' | 'center' | 'right'
}

type RenderProgress = { progress: number; stage: string }

const NativeRenderer = requireNativeModule('NomadicVideoRenderer')

export function renderNomadicVideo(
  source: string,
  destination: string,
  overlays: NativeVideoOverlay[],
  trim: { startAt: number; endAt: number },
  settings: { muted: boolean; cropX: number; cropY: number; cropScale: number },
) {
  return NativeRenderer.render(source, destination, overlays, trim.startAt, trim.endAt, settings.muted, settings.cropX, settings.cropY, settings.cropScale) as Promise<string>
}

export function listenForRenderProgress(listener: (event: RenderProgress) => void) {
  return NativeRenderer.addListener('onRenderProgress', listener)
}
