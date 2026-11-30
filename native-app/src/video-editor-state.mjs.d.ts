import type { VideoOverlayDraft } from './api'
export function updateLayer(layers: VideoOverlayDraft[], id: string, changes: Partial<VideoOverlayDraft>): VideoOverlayDraft[]
export function removeLayer(layers: VideoOverlayDraft[], id: string): VideoOverlayDraft[]
export function duplicateLayer(layers: VideoOverlayDraft[], id: string, nextId: string): VideoOverlayDraft[]
export function moveLayerTiming(layer: VideoOverlayDraft, delta: number, duration: number): VideoOverlayDraft
export function pushHistory(history: VideoOverlayDraft[][], present: VideoOverlayDraft[], limit?: number): VideoOverlayDraft[][]
