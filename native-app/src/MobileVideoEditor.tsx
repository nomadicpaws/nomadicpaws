import React, { useEffect, useRef, useState } from 'react'
import {
  KeyboardAvoidingView,
  Image,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { VideoView } from 'expo-video'
import type { VideoOverlayDraft } from './api'
import { duplicateLayer as duplicateLayerState, removeLayer, updateLayer } from './video-editor-state.mjs'

const BARK = '#3f352a'
const CREAM = '#fdfaf5'
const SAND = '#f4eee1'
const TERRACOTTA = '#c1734b'
const SAGE = '#8b9a7c'
const MIN_DURATION = 0.35

type Tool = 'main' | 'edit' | 'text' | 'captions' | 'stickers' | 'audio' | 'canvas'

type Props = {
  player: any
  title: string
  timeline: VideoOverlayDraft[]
  onTimelineChange: (timeline: VideoOverlayDraft[]) => void
  onClose: () => void
  onExport: () => void
  onSave: () => void
  exporting: boolean
  saving: boolean
  message?: string
  stickers: Array<{ id: string; label: string; glyph: string; sourceUri?: string }>
  trimStart: number
  trimEnd: number
  onTrimChange: (start: number, end: number) => void
  crop: { x: number; y: number; scale: number }
  onCropChange: (crop: { x: number; y: number; scale: number }) => void
}

type EditorSnapshot = { layers: VideoOverlayDraft[]; crop: { x: number; y: number; scale: number } }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const copyLayers = (layers: VideoOverlayDraft[]) => layers.map((layer) => ({ ...layer }))
const layerType = (layer: VideoOverlayDraft) => layer.type || (layer.presetId.startsWith('sticker-') ? 'sticker' : 'text')
const defaultEnd = (time: number, duration: number) => Math.min(Math.max(duration, time + 0.5), time + 3)
const formatTime = (value: number) => {
  const safe = Math.max(0, Number.isFinite(value) ? value : 0)
  return `${Math.floor(safe / 60)}:${String(Math.floor(safe % 60)).padStart(2, '0')}.${Math.floor((safe % 1) * 10)}`
}

function OverlayItem({
  layer,
  selected,
  canvasWidth,
  canvasHeight,
  currentTime,
  stickerUri,
  onSelect,
  onGestureStart,
  onChange,
  onGestureEnd,
  onDelete,
}: {
  layer: VideoOverlayDraft
  selected: boolean
  canvasWidth: number
  canvasHeight: number
  currentTime: number
  stickerUri?: string
  onSelect: () => void
  onGestureStart: () => void
  onChange: (changes: Partial<VideoOverlayDraft>) => void
  onGestureEnd: () => void
  onDelete: () => void
}) {
  const start = useRef({ x: 0, y: 0, scale: 1, rotation: 0, angle: 0, centerX: 0, centerY: 0 })
  const itemRef = useRef<View>(null)
  const live = useRef({ layer, canvasWidth, canvasHeight, onSelect, onGestureStart, onChange, onGestureEnd })
  live.current = { layer, canvasWidth, canvasHeight, onSelect, onGestureStart, onChange, onGestureEnd }
  const x = layer.x ?? (layerType(layer) === 'sticker' ? 0.72 : 0.5)
  const y = layer.y ?? (layerType(layer) === 'sticker' ? 0.62 : 0.72)
  const scale = layer.scale ?? 1
  const fontSize = layer.fontSize ?? (layerType(layer) === 'sticker' ? 64 : 34)
  const boxWidth = (layerType(layer) === 'sticker' ? canvasWidth * (240 / 1080) : canvasWidth * (850 / 1080)) * scale
  const boxHeight = (layerType(layer) === 'sticker' ? canvasHeight * (240 / 1920) : canvasHeight * (300 / 1920)) * scale
  const entrance = clamp((currentTime - layer.startAt) / 0.5, 0, 1)
  const entranceScale = layer.animation === 'Pop' ? 0.72 + entrance * 0.28 : 1
  const entranceY = layer.animation === 'Slide up' ? (1 - entrance) * 32 : 0
  const entranceOpacity = layer.animation === 'Fade' ? entrance : 1
  const revealProgress = clamp((currentTime - layer.startAt) / Math.max(0.1, layer.endAt - layer.startAt), 0, 1)
  const displayText = layer.animation === 'Word by word'
    ? layer.text.split(/\s+/).slice(0, Math.max(1, Math.ceil(layer.text.split(/\s+/).length * revealProgress))).join(' ')
    : layer.animation === 'Typewriter'
      ? [...layer.text].slice(0, Math.max(1, Math.ceil([...layer.text].length * revealProgress))).join('')
      : layer.text

  const moveResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      const current = live.current.layer
      live.current.onSelect()
      live.current.onGestureStart()
      start.current = { ...start.current, x: current.x ?? (layerType(current) === 'sticker' ? 0.72 : 0.5), y: current.y ?? (layerType(current) === 'sticker' ? 0.62 : 0.72), scale: current.scale || 1, rotation: current.rotation || 0 }
    },
    onPanResponderMove: (_, gesture) => live.current.onChange({
      x: clamp(start.current.x + gesture.dx / Math.max(1, live.current.canvasWidth), 0.04, 0.96),
      y: clamp(start.current.y + gesture.dy / Math.max(1, live.current.canvasHeight), 0.04, 0.96),
    }),
    onPanResponderRelease: () => live.current.onGestureEnd(),
    onPanResponderTerminate: () => live.current.onGestureEnd(),
  })).current

  const resizeResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      live.current.onGestureStart()
      start.current.scale = live.current.layer.scale || 1
    },
    onPanResponderMove: (_, gesture) => live.current.onChange({ scale: clamp(start.current.scale + (gesture.dx + gesture.dy) / 180, 0.35, 2.5) }),
    onPanResponderRelease: () => live.current.onGestureEnd(),
    onPanResponderTerminate: () => live.current.onGestureEnd(),
  })).current

  const rotateResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => {
      live.current.onGestureStart()
      const current = live.current.layer
      start.current.rotation = current.rotation || 0
      itemRef.current?.measureInWindow((pageX, pageY, width, height) => {
        start.current.centerX = pageX + width / 2
        start.current.centerY = pageY + height / 2
        start.current.angle = Math.atan2(event.nativeEvent.pageY - start.current.centerY, event.nativeEvent.pageX - start.current.centerX) * 180 / Math.PI
      })
    },
    onPanResponderMove: (event) => {
      const angle = Math.atan2(event.nativeEvent.pageY - start.current.centerY, event.nativeEvent.pageX - start.current.centerX) * 180 / Math.PI
      live.current.onChange({ rotation: Math.round(start.current.rotation + angle - start.current.angle) })
    },
    onPanResponderRelease: () => live.current.onGestureEnd(),
    onPanResponderTerminate: () => live.current.onGestureEnd(),
  })).current

  return (
    <View
      ref={itemRef}
      pointerEvents="box-none"
      style={[
        styles.overlay,
        {
          left: x * canvasWidth - boxWidth / 2,
          top: y * canvasHeight - boxHeight / 2 + entranceY,
          width: boxWidth,
          height: boxHeight,
          opacity: entranceOpacity,
          transform: [{ rotate: `${layer.rotation || 0}deg` }, { scale: entranceScale }],
          zIndex: layer.zIndex || 1,
        },
        selected && styles.overlaySelected,
      ]}
      {...moveResponder.panHandlers}
    >
      <View style={[styles.overlayContent, layer.boxed && { backgroundColor: layer.accentColor || BARK }]}> 
        {stickerUri ? <Image source={{ uri: stickerUri }} resizeMode="contain" style={styles.stickerImage} /> : <Text
          numberOfLines={layerType(layer) === 'sticker' ? 1 : 4}
          style={{
            color: layer.textColor || '#fff',
            fontFamily: layer.fontFamily === 'System' ? undefined : layer.fontFamily,
            fontSize: layerType(layer) === 'sticker' ? fontSize * scale : fontSize * Math.min(scale, 1.45),
            fontWeight: layer.fontFamily === 'System' ? '800' : undefined,
            textAlign: layer.alignment || 'center',
            textShadowColor: layer.boxed ? 'transparent' : layer.accentColor || BARK,
            textShadowRadius: layer.boxed ? 0 : 2,
            textShadowOffset: { width: 1, height: 1 },
          }}
        >
          {layer.uppercase ? displayText.toUpperCase() : displayText}
        </Text>}
      </View>
      {selected ? (
        <>
          <Pressable accessibilityLabel="Delete layer" hitSlop={12} onPress={(event) => { event.stopPropagation(); onDelete() }} style={[styles.handle, styles.deleteHandle]}><Text style={styles.deleteHandleText}>×</Text></Pressable>
          <View accessibilityLabel="Rotate layer" style={[styles.handle, styles.rotateHandle]} {...rotateResponder.panHandlers}><Text style={styles.handleText}>↻</Text></View>
          <View accessibilityLabel="Resize layer" style={[styles.handle, styles.resizeHandle]} {...resizeResponder.panHandlers}><Text style={styles.handleText}>↘</Text></View>
        </>
      ) : null}
    </View>
  )
}

function TimelineLayer({
  layer,
  duration,
  width,
  selected,
  onSelect,
  onGestureStart,
  onChange,
  onGestureEnd,
}: {
  layer: VideoOverlayDraft
  duration: number
  width: number
  selected: boolean
  onSelect: () => void
  onGestureStart: () => void
  onChange: (changes: Partial<VideoOverlayDraft>) => void
  onGestureEnd: () => void
}) {
  const baseline = useRef({ startAt: 0, endAt: 1 })
  const safeDuration = Math.max(0.5, duration)
  const live = useRef({ layer, safeDuration, width, onSelect, onGestureStart, onChange, onGestureEnd })
  live.current = { layer, safeDuration, width, onSelect, onGestureStart, onChange, onGestureEnd }
  const left = clamp(layer.startAt / safeDuration, 0, 1) * width
  const clipWidth = Math.max(24, clamp((layer.endAt - layer.startAt) / safeDuration, 0, 1) * width)
  const drag = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      live.current.onSelect()
      live.current.onGestureStart()
      baseline.current = { startAt: live.current.layer.startAt, endAt: live.current.layer.endAt }
    },
    onPanResponderMove: (_, gesture) => {
      const delta = gesture.dx / Math.max(1, live.current.width) * live.current.safeDuration
      const length = baseline.current.endAt - baseline.current.startAt
      const startAt = clamp(baseline.current.startAt + delta, 0, Math.max(0, live.current.safeDuration - length))
      live.current.onChange({ startAt, endAt: startAt + length })
    },
    onPanResponderRelease: () => live.current.onGestureEnd(),
    onPanResponderTerminate: () => live.current.onGestureEnd(),
  })).current
  const leftHandle = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { live.current.onGestureStart(); baseline.current = { startAt: live.current.layer.startAt, endAt: live.current.layer.endAt } },
    onPanResponderMove: (_, gesture) => live.current.onChange({ startAt: clamp(baseline.current.startAt + gesture.dx / Math.max(1, live.current.width) * live.current.safeDuration, 0, baseline.current.endAt - MIN_DURATION) }),
    onPanResponderRelease: () => live.current.onGestureEnd(),
    onPanResponderTerminate: () => live.current.onGestureEnd(),
  })).current
  const rightHandle = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { live.current.onGestureStart(); baseline.current = { startAt: live.current.layer.startAt, endAt: live.current.layer.endAt } },
    onPanResponderMove: (_, gesture) => live.current.onChange({ endAt: clamp(baseline.current.endAt + gesture.dx / Math.max(1, live.current.width) * live.current.safeDuration, baseline.current.startAt + MIN_DURATION, live.current.safeDuration) }),
    onPanResponderRelease: () => live.current.onGestureEnd(),
    onPanResponderTerminate: () => live.current.onGestureEnd(),
  })).current
  return (
    <View style={styles.trackRow}>
      <Text style={styles.trackIcon}>{layerType(layer) === 'sticker' ? '🐾' : layerType(layer) === 'caption' ? 'CC' : 'T'}</Text>
      <View style={styles.trackRail}>
        <View style={[styles.timelineClip, { left, width: Math.min(clipWidth, Math.max(24, width - left)) }, selected && styles.timelineClipSelected]} {...drag.panHandlers}>
          {selected ? <View style={styles.trimHandle} {...leftHandle.panHandlers} /> : null}
          <Text numberOfLines={1} style={styles.timelineClipText}>{layer.text || layer.name}</Text>
          {selected ? <View style={[styles.trimHandle, styles.trimHandleRight]} {...rightHandle.panHandlers} /> : null}
        </View>
      </View>
    </View>
  )
}

export default function MobileVideoEditor(props: Props) {
  const { player, timeline, onTimelineChange } = props
  const [selectedId, setSelectedId] = useState<string>()
  const [tool, setTool] = useState<Tool>('main')
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(Math.max(1, Number(player?.duration) || 1))
  const [playing, setPlaying] = useState(false)
  const [timelineWidth, setTimelineWidth] = useState(280)
  const [canvas, setCanvas] = useState({ width: 240, height: 426 })
  const [sourceSize, setSourceSize] = useState({ width: 9, height: 16 })
  const [draftText, setDraftText] = useState('Cheeto has thoughts…')
  const [editingSelected, setEditingSelected] = useState(false)
  const [history, setHistory] = useState<EditorSnapshot[]>([])
  const [future, setFuture] = useState<EditorSnapshot[]>([])
  const gestureStart = useRef<VideoOverlayDraft[] | undefined>(undefined)
  const cropGestureStart = useRef<EditorSnapshot | undefined>(undefined)
  const timelineRef = useRef(timeline)
  timelineRef.current = timeline
  const cropRef = useRef(props.crop)
  cropRef.current = props.crop
  const editorLive = useRef({ onCropChange: props.onCropChange, canvas })
  editorLive.current = { onCropChange: props.onCropChange, canvas }
  const selected = timeline.find((item) => item.id === selectedId)
  const visibleLayers = [...timeline]
    .filter((item) => currentTime >= item.startAt && currentTime <= item.endAt)
    .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))

  useEffect(() => {
    player.timeUpdateEventInterval = 0.05
    const timeSubscription = player.addListener('timeUpdate', ({ currentTime: next }: { currentTime: number }) => setCurrentTime(next))
    const playingSubscription = player.addListener('playingChange', ({ isPlaying }: { isPlaying: boolean }) => setPlaying(isPlaying))
    const loadedSubscription = player.addListener('sourceLoad', ({ duration: next, availableVideoTracks }: { duration: number; availableVideoTracks?: Array<{ size?: { width: number; height: number } }> }) => {
      setDuration(Math.max(0.5, next || 1))
      const size = availableVideoTracks?.[0]?.size
      if (size?.width && size?.height) setSourceSize(size)
    })
    const endSubscription = player.addListener('playToEnd', () => { setPlaying(false); setCurrentTime(0); player.currentTime = 0 })
    setDuration(Math.max(0.5, Number(player.duration) || 1))
    return () => { timeSubscription.remove(); playingSubscription.remove(); loadedSubscription.remove(); endSubscription.remove() }
  }, [player])

  const commit = (next: VideoOverlayDraft[]) => {
    setHistory((items) => [...items, { layers: copyLayers(timelineRef.current), crop: { ...cropRef.current } }].slice(-50))
    setFuture([])
    onTimelineChange(next)
  }
  const updateSelected = (changes: Partial<VideoOverlayDraft>, record = true) => {
    if (!selectedId) return
    const next = updateLayer(timelineRef.current, selectedId, changes)
    if (record) commit(next)
    else onTimelineChange(next)
  }
  const beginGesture = () => { if (!gestureStart.current) gestureStart.current = copyLayers(timelineRef.current) }
  const endGesture = () => {
    if (!gestureStart.current) return
    const before = gestureStart.current
    gestureStart.current = undefined
    if (JSON.stringify(before) !== JSON.stringify(timelineRef.current)) {
      setHistory((items) => [...items, { layers: copyLayers(before), crop: { ...cropRef.current } }].slice(-50))
      setFuture([])
    }
  }
  const undo = () => {
    const previous = history.at(-1)
    if (!previous) return
    setFuture((items) => [{ layers: copyLayers(timelineRef.current), crop: { ...cropRef.current } }, ...items].slice(0, 50))
    setHistory((items) => items.slice(0, -1))
    onTimelineChange(copyLayers(previous.layers))
    props.onCropChange({ ...previous.crop })
    if (selectedId && !previous.layers.some((item) => item.id === selectedId)) setSelectedId(undefined)
  }
  const redo = () => {
    const next = future[0]
    if (!next) return
    setHistory((items) => [...items, { layers: copyLayers(timelineRef.current), crop: { ...cropRef.current } }].slice(-50))
    setFuture((items) => items.slice(1))
    onTimelineChange(copyLayers(next.layers))
    props.onCropChange({ ...next.crop })
  }
  const addLayer = (kind: 'text' | 'caption' | 'sticker', value: string, label: string, stickerId?: string) => {
    const id = `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const zIndex = Math.max(0, ...timeline.map((item) => item.zIndex || 0)) + 1
    const layer: VideoOverlayDraft = {
      id,
      type: kind,
      presetId: kind === 'sticker' ? `sticker-${stickerId || label.toLowerCase().replace(/\s+/g, '-')}` : kind,
      name: label,
      fontId: 'clean',
      fontName: 'AvenirNext-Heavy',
      fontFamily: 'System',
      text: value,
      textColor: '#ffffff',
      accentColor: BARK,
      startAt: clamp(currentTime, 0, Math.max(0, duration - MIN_DURATION)),
      endAt: defaultEnd(currentTime, duration),
      animation: kind === 'caption' ? 'Word by word' : 'Fade',
      boxed: kind !== 'sticker',
      uppercase: false,
      x: 0.5,
      y: kind === 'sticker' ? 0.52 : kind === 'caption' ? 0.78 : 0.68,
      scale: 1,
      rotation: 0,
      zIndex,
      fontSize: kind === 'sticker' ? 64 : kind === 'caption' ? 30 : 38,
      alignment: 'center',
    }
    commit([...timeline, layer])
    setSelectedId(id)
    setTool('main')
  }
  const duplicate = () => {
    if (!selected) return
    const id = `${selected.id}-copy-${Date.now()}`
    commit(duplicateLayerState(timeline, selected.id, id))
    setSelectedId(id)
  }
  const remove = () => {
    if (!selectedId) return
    commit(removeLayer(timeline, selectedId))
    setSelectedId(undefined)
    setEditingSelected(false)
    setTool('main')
  }
  const arrange = (direction: 1 | -1) => {
    if (!selected) return
    updateSelected({ zIndex: clamp((selected.zIndex || 1) + direction, 1, Math.max(2, timeline.length + 1)) })
  }
  const seek = (time: number) => {
    const next = clamp(time, 0, duration)
    player.currentTime = next
    setCurrentTime(next)
  }
  const togglePlay = () => playing ? player.pause() : player.play()
  const fillScale = Math.max(canvas.width / Math.max(1, sourceSize.width), canvas.height / Math.max(1, sourceSize.height))
  const baseVideoSize = { width: sourceSize.width * fillScale, height: sourceSize.height * fillScale }
  const cropOverflow = {
    x: Math.max(0, baseVideoSize.width * props.crop.scale - canvas.width),
    y: Math.max(0, baseVideoSize.height * props.crop.scale - canvas.height),
  }
  const cropStart = useRef({ x: 0, y: 0 })
  const cropResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      cropGestureStart.current = { layers: copyLayers(timelineRef.current), crop: { ...cropRef.current } }
      cropStart.current = { x: cropRef.current.x, y: cropRef.current.y }
    },
    onPanResponderMove: (_, gesture) => editorLive.current.onCropChange({
      ...cropRef.current,
      x: clamp(cropStart.current.x + gesture.dx / Math.max(1, editorLive.current.canvas.width * 0.5), -1, 1),
      y: clamp(cropStart.current.y + gesture.dy / Math.max(1, editorLive.current.canvas.height * 0.5), -1, 1),
    }),
    onPanResponderRelease: () => {
      if (cropGestureStart.current && JSON.stringify(cropGestureStart.current.crop) !== JSON.stringify(cropRef.current)) {
        setHistory((items) => [...items, cropGestureStart.current!].slice(-50))
        setFuture([])
      }
      cropGestureStart.current = undefined
    },
  })).current
  const changeCropScale = (delta: number) => {
    setHistory((items) => [...items, { layers: copyLayers(timelineRef.current), crop: { ...cropRef.current } }].slice(-50))
    setFuture([])
    props.onCropChange({ ...cropRef.current, scale: clamp(cropRef.current.scale + delta, 1, 3) })
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.editor}>
      <View style={styles.topbar}>
        <Pressable accessibilityLabel="Close video editor" onPress={props.onClose} style={styles.topButton}><Text style={styles.topButtonText}>‹</Text></Pressable>
        <View style={styles.titleWrap}><Text numberOfLines={1} style={styles.title}>{props.title || 'Untitled video'}</Text><Text style={styles.savedHint}>Autosave on</Text></View>
        <Pressable accessibilityLabel="Undo" disabled={!history.length} onPress={undo} style={[styles.topButton, !history.length && styles.disabled]}><Text style={styles.undoText}>↶</Text></Pressable>
        <Pressable accessibilityLabel="Redo" disabled={!future.length} onPress={redo} style={[styles.topButton, !future.length && styles.disabled]}><Text style={styles.undoText}>↷</Text></Pressable>
        <Pressable accessibilityLabel="Export video" disabled={props.exporting} onPress={props.onExport} style={styles.doneButton}><Text style={styles.doneText}>{props.exporting ? 'Making…' : 'Export'}</Text></Pressable>
      </View>

      <View style={styles.canvasArea}>
        <View
          onLayout={(event) => setCanvas({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
          style={styles.canvas}
        >
          <View
            style={{
              position: 'absolute',
              width: baseVideoSize.width,
              height: baseVideoSize.height,
              left: (canvas.width - baseVideoSize.width) / 2,
              top: (canvas.height - baseVideoSize.height) / 2,
              transform: [
                { translateX: props.crop.x * cropOverflow.x / 2 },
                { translateY: props.crop.y * cropOverflow.y / 2 },
                { scale: props.crop.scale },
              ],
            }}
            {...(tool === 'canvas' ? cropResponder.panHandlers : {})}
          >
            <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls={false} contentFit="cover" />
          </View>
          {tool !== 'canvas' ? <Pressable accessibilityLabel="Finish editing selected object" onPress={() => { setSelectedId(undefined); setEditingSelected(false); setTool('main') }} style={StyleSheet.absoluteFill} /> : null}
          {visibleLayers.map((layer) => (
            <OverlayItem
              key={layer.id}
              layer={layer}
              selected={layer.id === selectedId}
              canvasWidth={canvas.width}
              canvasHeight={canvas.height}
              currentTime={currentTime}
              stickerUri={props.stickers.find((item) => `sticker-${item.id}` === layer.presetId)?.sourceUri}
              onSelect={() => setSelectedId(layer.id)}
              onGestureStart={beginGesture}
              onChange={(changes) => {
                const next = updateLayer(timelineRef.current, layer.id, changes)
                onTimelineChange(next)
              }}
              onGestureEnd={endGesture}
              onDelete={() => {
                commit(removeLayer(timelineRef.current, layer.id))
                setSelectedId(undefined)
                setTool('main')
              }}
            />
          ))}
        </View>
      </View>

      <View style={styles.transport}>
        <Pressable accessibilityLabel={playing ? 'Pause' : 'Play'} onPress={togglePlay} style={styles.playButton}><Text style={styles.playText}>{playing ? 'Ⅱ' : '▶'}</Text></Pressable>
        <Text style={styles.time}>{formatTime(currentTime)}</Text>
        <View
          accessibilityLabel="Video scrubber"
          onLayout={(event) => setTimelineWidth(event.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onResponderGrant={(event) => seek(event.nativeEvent.locationX / Math.max(1, timelineWidth) * duration)}
          onResponderMove={(event) => seek(event.nativeEvent.locationX / Math.max(1, timelineWidth) * duration)}
          style={styles.scrubber}
        >
          <View style={[styles.scrubberFill, { width: `${clamp(currentTime / Math.max(duration, 0.1), 0, 1) * 100}%` }]} />
          <View style={[styles.scrubberThumb, { left: `${clamp(currentTime / Math.max(duration, 0.1), 0, 1) * 100}%` }]} />
        </View>
        <Text style={styles.time}>{formatTime(duration)}</Text>
      </View>

      <View style={styles.timeline}>
        <View style={styles.timelineHeader}><Text style={styles.timelineTitle}>TIMELINE</Text><Text style={styles.timelineHelp}>Drag clips · pull white ends to trim</Text></View>
        <ScrollView showsVerticalScrollIndicator={false} style={styles.tracks}>
          <View style={styles.trackRow}>
            <Text style={styles.trackIcon}>▶</Text>
            <View style={styles.trackRail}><View style={[styles.videoTrack, { left: clamp(props.trimStart / Math.max(duration, 0.1), 0, 1) * timelineWidth, width: Math.max(24, (clamp((props.trimEnd || duration) / Math.max(duration, 0.1), 0, 1) - clamp(props.trimStart / Math.max(duration, 0.1), 0, 1)) * timelineWidth) }]}><Text style={styles.videoTrackText}>Main video</Text></View></View>
          </View>
          {[...timeline].sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0)).map((layer) => (
            <TimelineLayer
              key={layer.id}
              layer={layer}
              duration={duration}
              width={timelineWidth}
              selected={selectedId === layer.id}
              onSelect={() => { setSelectedId(layer.id); seek(layer.startAt) }}
              onGestureStart={beginGesture}
              onChange={(changes) => {
                const next = updateLayer(timelineRef.current, layer.id, changes)
                onTimelineChange(next)
              }}
              onGestureEnd={endGesture}
            />
          ))}
        </ScrollView>
        <View pointerEvents="none" style={[styles.playhead, { left: 36 + clamp(currentTime / Math.max(duration, 0.1), 0, 1) * timelineWidth }]} />
      </View>

      {selected && editingSelected && layerType(selected) !== 'sticker' ? (
        <View style={styles.composer}>
          <TextInput autoFocus value={draftText} onChangeText={setDraftText} placeholder="Edit text" placeholderTextColor="#8e8172" style={styles.textInput} />
          <Pressable onPress={() => { updateSelected({ text: draftText.trim() || selected.text }); setEditingSelected(false) }} style={styles.addButton}><Text style={styles.addButtonText}>Apply</Text></Pressable>
        </View>
      ) : selected ? (
        <View style={styles.contextBar}>
          <Pressable accessibilityLabel="Done editing object" onPress={() => { setSelectedId(undefined); setEditingSelected(false); setTool('main') }} style={styles.contextAction}><Text style={styles.contextIcon}>✓</Text><Text style={styles.contextText}>Done</Text></Pressable>
          {layerType(selected) !== 'sticker' ? <Pressable onPress={() => { setDraftText(selected.text); setEditingSelected(true) }} style={styles.contextAction}><Text style={styles.contextIcon}>Aa</Text><Text style={styles.contextText}>Edit</Text></Pressable> : null}
          <Pressable onPress={duplicate} style={styles.contextAction}><Text style={styles.contextIcon}>⧉</Text><Text style={styles.contextText}>Duplicate</Text></Pressable>
          <Pressable onPress={() => arrange(1)} style={styles.contextAction}><Text style={styles.contextIcon}>↑</Text><Text style={styles.contextText}>Forward</Text></Pressable>
          <Pressable onPress={() => updateSelected({ animation: selected.animation === 'None' ? 'Fade' : selected.animation === 'Fade' ? 'Pop' : selected.animation === 'Pop' ? 'Slide up' : 'None' })} style={styles.contextAction}><Text style={styles.contextIcon}>✦</Text><Text style={styles.contextText}>Animation</Text></Pressable>
          <Pressable accessibilityLabel="Delete selected layer" onPress={remove} style={[styles.contextAction, styles.deleteAction]}><Text style={styles.deleteIcon}>⌫</Text><Text style={styles.deleteText}>Delete</Text></Pressable>
        </View>
      ) : tool === 'text' || tool === 'captions' ? (
        <View style={styles.composer}>
          <TextInput autoFocus value={draftText} onChangeText={setDraftText} placeholder={tool === 'captions' ? 'Correct or add caption text' : 'Type your text'} placeholderTextColor="#8e8172" style={styles.textInput} />
          <Pressable onPress={() => addLayer(tool === 'captions' ? 'caption' : 'text', draftText.trim() || 'Cheeto has thoughts…', tool === 'captions' ? 'Caption' : 'Text')} style={styles.addButton}><Text style={styles.addButtonText}>Add at {formatTime(currentTime)}</Text></Pressable>
        </View>
      ) : tool === 'stickers' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stickerTray}>
          {props.stickers.map(({ id, glyph, label, sourceUri }) => (
            <Pressable key={id} accessibilityLabel={`Add ${label} sticker`} onPress={() => addLayer('sticker', glyph, label, id)} style={styles.stickerButton}>{sourceUri ? <Image source={{ uri: sourceUri }} style={styles.stickerTrayImage} resizeMode="contain" /> : <Text style={styles.stickerGlyph}>{glyph}</Text>}<Text style={styles.stickerLabel}>{label}</Text></Pressable>
          ))}
        </ScrollView>
      ) : tool === 'edit' ? (
        <View style={styles.audioBar}>
          <Pressable onPress={() => props.onTrimChange(currentTime, Math.max(currentTime + MIN_DURATION, props.trimEnd || duration))} style={styles.audioButton}><Text style={styles.audioText}>Set start · {formatTime(props.trimStart)}</Text></Pressable>
          <Pressable onPress={() => props.onTrimChange(props.trimStart, Math.max(props.trimStart + MIN_DURATION, currentTime))} style={styles.audioButton}><Text style={styles.audioText}>Set end · {formatTime(props.trimEnd || duration)}</Text></Pressable>
          <Pressable onPress={() => props.onTrimChange(0, duration)} style={styles.rateButton}><Text style={styles.rateText}>Reset</Text></Pressable>
        </View>
      ) : tool === 'audio' ? (
        <View style={styles.audioBar}>
          <Pressable onPress={() => { player.muted = !player.muted }} style={styles.audioButton}><Text style={styles.audioText}>{player.muted ? 'Unmute original' : 'Mute original'}</Text></Pressable>
          <Text style={styles.audioNote}>Original audio only · the export matches this setting.</Text>
        </View>
      ) : tool === 'canvas' ? (
        <View style={styles.audioBar}>
          <Pressable onPress={() => changeCropScale(-0.1)} style={styles.rateButton}><Text style={styles.rateText}>−</Text></Pressable>
          <Text style={styles.audioNote}>Drag video to reposition · Zoom {props.crop.scale.toFixed(1)}×</Text>
          <Pressable onPress={() => changeCropScale(0.1)} style={styles.rateButton}><Text style={styles.rateText}>＋</Text></Pressable>
          <Pressable onPress={() => setTool('main')} style={styles.audioButton}><Text style={styles.audioText}>✓ Done</Text></Pressable>
        </View>
      ) : (
        <View style={styles.toolBar}>
          {([['edit', '✂', 'Edit'], ['text', 'T', 'Text'], ['captions', 'CC', 'Captions'], ['stickers', '🐾', 'Sticker'], ['audio', '♪', 'Audio'], ['canvas', '▣', 'Canvas']] as Array<[Tool, string, string]>).map(([id, icon, label]) => (
            <Pressable key={id} onPress={() => setTool(id)} style={styles.tool}><Text style={styles.toolIcon}>{icon}</Text><Text style={styles.toolText}>{label}</Text></Pressable>
          ))}
        </View>
      )}
      {tool !== 'main' && !selected ? <Pressable onPress={() => setTool('main')} style={styles.dismissTool}><Text style={styles.dismissText}>Done</Text></Pressable> : null}
      {props.message ? <Text numberOfLines={2} style={styles.message}>{props.message}</Text> : null}
      <Pressable accessibilityLabel="Save project" onPress={props.onSave} disabled={props.saving} style={styles.hiddenSave}><Text>{props.saving ? 'Saving' : 'Save'}</Text></Pressable>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  editor: { flex: 1, backgroundColor: '#161412', paddingTop: Platform.OS === 'ios' ? 8 : 0 },
  topbar: { minHeight: 56, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#403a34' },
  topButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  topButtonText: { color: '#fff', fontSize: 38, lineHeight: 39, fontWeight: '300' },
  undoText: { color: '#fff', fontSize: 24 },
  disabled: { opacity: 0.28 },
  titleWrap: { flex: 1, minWidth: 60 },
  title: { color: '#fff', fontWeight: '800', fontSize: 14, textAlign: 'center' },
  savedHint: { color: '#a49b91', fontSize: 9, textAlign: 'center', marginTop: 2 },
  doneButton: { minHeight: 38, borderRadius: 19, backgroundColor: TERRACOTTA, justifyContent: 'center', paddingHorizontal: 13 },
  doneText: { color: '#fff', fontWeight: '900', fontSize: 12 },
  canvasArea: { flex: 1, minHeight: 210, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, overflow: 'hidden' },
  canvas: { height: '100%', aspectRatio: 9 / 16, maxWidth: '92%', backgroundColor: '#000', borderRadius: 12, overflow: 'hidden' },
  overlay: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent', borderStyle: 'dashed' },
  overlaySelected: { borderColor: '#fff' },
  overlayContent: { width: '100%', height: '100%', padding: 6, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  stickerImage: { width: '100%', height: '100%' },
  handle: { position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  rotateHandle: { top: -15, right: -15 },
  resizeHandle: { bottom: -15, right: -15 },
  deleteHandle: { top: -15, left: -15, backgroundColor: '#b95545' },
  deleteHandleText: { color: '#fff', fontSize: 20, lineHeight: 21, fontWeight: '700' },
  handleText: { color: BARK, fontSize: 15, fontWeight: '900' },
  transport: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  playButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  playText: { color: '#191613', fontSize: 13, fontWeight: '900', marginLeft: 1 },
  time: { color: '#c9c2ba', fontVariant: ['tabular-nums'], fontSize: 10, minWidth: 35 },
  scrubber: { flex: 1, height: 20, justifyContent: 'center' },
  scrubberFill: { height: 3, borderRadius: 2, backgroundColor: TERRACOTTA },
  scrubberThumb: { position: 'absolute', width: 13, height: 13, borderRadius: 7, backgroundColor: '#fff', marginLeft: -6 },
  timeline: { height: 160, backgroundColor: '#211e1b', paddingHorizontal: 10, paddingTop: 7 },
  timelineHeader: { height: 21, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timelineTitle: { color: '#a89f95', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  timelineHelp: { color: '#756d65', fontSize: 8 },
  tracks: { flex: 1 },
  trackRow: { height: 35, flexDirection: 'row', alignItems: 'center' },
  trackIcon: { width: 27, color: '#d4cbc2', textAlign: 'center', fontWeight: '900', fontSize: 10 },
  trackRail: { flex: 1, height: 29, position: 'relative', backgroundColor: '#2b2723', borderRadius: 5, overflow: 'hidden' },
  videoTrack: { position: 'absolute', height: 29, backgroundColor: '#635747', justifyContent: 'center', paddingHorizontal: 8, borderRadius: 5 },
  videoTrackText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  timelineClip: { position: 'absolute', height: 27, top: 1, borderRadius: 5, backgroundColor: SAGE, justifyContent: 'center', paddingHorizontal: 8, borderWidth: 1, borderColor: 'transparent' },
  timelineClipSelected: { borderColor: '#fff', backgroundColor: TERRACOTTA },
  timelineClipText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  trimHandle: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 8, backgroundColor: '#fff', borderTopLeftRadius: 4, borderBottomLeftRadius: 4, zIndex: 4 },
  trimHandleRight: { left: undefined, right: 0, borderRadius: 0, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  playhead: { position: 'absolute', top: 25, bottom: 0, width: 2, backgroundColor: '#fff', zIndex: 20 },
  contextBar: { minHeight: 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: '#191715', paddingHorizontal: 4 },
  contextAction: { minWidth: 56, minHeight: 58, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  contextIcon: { color: '#fff', fontSize: 20, fontWeight: '700' },
  contextText: { color: '#ddd5cc', fontSize: 9, marginTop: 4, fontWeight: '700' },
  deleteAction: { backgroundColor: '#422521', borderRadius: 12 },
  deleteIcon: { color: '#ff9c8f', fontSize: 20 },
  deleteText: { color: '#ff9c8f', fontSize: 9, marginTop: 4, fontWeight: '900' },
  toolBar: { minHeight: 67, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', backgroundColor: '#191715' },
  tool: { minWidth: 51, minHeight: 58, alignItems: 'center', justifyContent: 'center' },
  toolIcon: { color: '#fff', fontSize: 19, fontWeight: '900' },
  toolText: { color: '#cfc6bd', fontSize: 9, marginTop: 4, fontWeight: '700' },
  composer: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 9, backgroundColor: '#191715' },
  textInput: { flex: 1, minHeight: 46, borderRadius: 12, paddingHorizontal: 13, color: BARK, backgroundColor: '#fff', fontSize: 15 },
  addButton: { minHeight: 46, justifyContent: 'center', borderRadius: 12, paddingHorizontal: 13, backgroundColor: TERRACOTTA },
  addButtonText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  stickerTray: { minHeight: 76, alignItems: 'center', gap: 8, paddingHorizontal: 9, backgroundColor: '#191715' },
  stickerButton: { width: 61, height: 64, borderRadius: 12, backgroundColor: '#2a2622', alignItems: 'center', justifyContent: 'center' },
  stickerGlyph: { fontSize: 27 },
  stickerTrayImage: { width: 36, height: 36 },
  stickerLabel: { color: '#cfc6bd', fontSize: 8, marginTop: 4 },
  audioBar: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, backgroundColor: '#191715' },
  audioButton: { flex: 1, minHeight: 44, borderRadius: 11, backgroundColor: '#2d2925', alignItems: 'center', justifyContent: 'center' },
  audioText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  audioNote: { flex: 1, color: '#bdb4ab', fontSize: 10, lineHeight: 14 },
  rateButton: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: '#61584f', alignItems: 'center', justifyContent: 'center' },
  rateText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  dismissTool: { position: 'absolute', right: 12, bottom: 75, minWidth: 54, height: 30, borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  dismissText: { color: BARK, fontSize: 10, fontWeight: '900' },
  message: { position: 'absolute', left: 10, right: 10, top: 59, color: '#fff', backgroundColor: '#743c2aee', borderRadius: 8, padding: 7, fontSize: 10, textAlign: 'center' },
  hiddenSave: { position: 'absolute', width: 1, height: 1, opacity: 0 },
})
