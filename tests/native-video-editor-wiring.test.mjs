import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const app = readFileSync('native-app/App.tsx', 'utf8')
const renderer = readFileSync('native-app/modules/nomadic-video-renderer/ios/NomadicVideoRendererModule.swift', 'utf8')
const bridge = readFileSync('native-app/modules/nomadic-video-renderer/index.ts', 'utf8')
const mobileEditor = readFileSync('native-app/src/MobileVideoEditor.tsx', 'utf8')

test('video stickers are visible in preview and exported as sticker layers', () => {
  assert.match(app, /videoStickerPreviewStack/)
  assert.match(app, /sticker \? "sticker" : "overlay"/)
  assert.match(bridge, /'overlay' \| 'sticker' \| 'end-credit'/)
  assert.match(renderer, /overlay\.layout == "sticker"/)
  assert.match(renderer, /AppleColorEmoji/)
})

test('mobile video editing uses a full-screen canvas, synchronized timeline, and contextual controls', () => {
  assert.match(app, /presentationStyle="fullScreen"/)
  assert.match(mobileEditor, /player\.addListener\('timeUpdate'/)
  assert.match(mobileEditor, /PanResponder\.create/)
  assert.match(mobileEditor, /Drag clips · pull white ends to trim/)
  assert.match(mobileEditor, /Delete selected layer/)
  assert.match(mobileEditor, /const undo =/)
  assert.match(mobileEditor, /const redo =/)
})

test('preview and native export share normalized overlay geometry and audio mute state', () => {
  for (const field of ['x', 'y', 'scale', 'rotation', 'zIndex', 'fontSize', 'alignment']) {
    assert.match(bridge, new RegExp(`${field}:`))
    assert.match(renderer, new RegExp(field === 'zIndex' ? `\\.zIndex` : `overlay\\.${field}`))
  }
  assert.match(renderer, /overlays\.sorted/)
  assert.match(renderer, /if !muted/)
})

test('overlay transforms keep one stable touch responder and provide direct finish and delete actions', () => {
  assert.match(mobileEditor, /const moveResponder = useRef\(PanResponder\.create/)
  assert.match(mobileEditor, /start\.current\.x \+ gesture\.dx/)
  assert.match(mobileEditor, /measureInWindow/)
  assert.match(mobileEditor, /Delete layer/)
  assert.match(mobileEditor, /Done editing object/)
  assert.match(mobileEditor, /Finish editing selected object/)
})

test('video crop is normalized, persisted, undoable, and sent to the native renderer', () => {
  assert.match(app, /cropX/)
  assert.match(app, /cropScale/)
  assert.match(mobileEditor, /cropResponder/)
  assert.match(mobileEditor, /Drag video to reposition/)
  assert.match(bridge, /cropX: number; cropY: number; cropScale: number/)
  assert.match(renderer, /aspectFillTransform\(track: sourceVideo, outputSize: outputSize, cropX: cropX, cropY: cropY, cropScale: cropScale\)/)
})

test('the outer page opens the editor beside the selected video preview', () => {
  const preview = app.indexOf('<View style={styles.videoPreview}>')
  const editorAction = app.indexOf('Open editor · {clip.name}')
  assert.ok(preview > 0 && editorAction > preview && editorAction - preview < 6000)
})

test('every bundled Cheeto sticker referenced by the editor exists', () => {
  for (const name of ['cheeto-approved-v1.png', 'cheeto-rest-v1.png', 'cheeto-adventure-v1.png']) {
    assert.equal(existsSync(`native-app/assets/stickers/${name}`), true, `${name} should be bundled`)
  }
})

test('the approved full-screen ending credit uses its real-photo camera asset', () => {
  assert.match(app, /cheeto-camera-photo\.png/)
  assert.match(renderer, /CGRect\(origin: \.zero, size: outputSize\)/)
  assert.equal(existsSync('native-app/assets/cheeto-camera-photo.png'), true)
})

test('past-media intake is unlimited and preserves partial batch success', () => {
  const pastMediaFlow = app.slice(app.indexOf('async function uploadPastMedia()'), app.indexOf('const visible = media.filter'))
  assert.match(pastMediaFlow, /selectionLimit: 0/)
  assert.match(pastMediaFlow, /savedCount \+= 1/)
  assert.match(pastMediaFlow, /if \(savedCount\) onUploaded\(\)/)
  assert.match(pastMediaFlow, /failures\.push/)
})

test('new video projects reset stale editor settings', () => {
  const resetFlow = app.slice(app.indexOf('function newProject()'), app.indexOf('async function openProject'))
  for (const setter of ['setPresetId', 'setFontId', 'setText', 'setTextColor', 'setAccentColor', 'setStartAt', 'setEndAt', 'setAnimation']) {
    assert.match(resetFlow, new RegExp(`${setter}\\(`))
  }
})

