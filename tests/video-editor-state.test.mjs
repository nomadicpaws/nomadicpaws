import test from 'node:test'
import assert from 'node:assert/strict'
import { duplicateLayer, moveLayerTiming, pushHistory, removeLayer, updateLayer } from '../native-app/src/video-editor-state.mjs'

const layer = { id: 'paw', name: 'Paw', startAt: 2, endAt: 5, x: 0.5, y: 0.5, zIndex: 1 }

test('video editor transformations stay immutable and address stable layer ids', () => {
  const original = [layer]
  const moved = updateLayer(original, 'paw', { x: 0.8, rotation: 12 })
  assert.equal(original[0].x, 0.5)
  assert.deepEqual(moved[0], { ...layer, x: 0.8, rotation: 12 })
  assert.deepEqual(removeLayer(moved, 'paw'), [])
})

test('duplicate offsets the copy and raises it above existing layers', () => {
  const layers = duplicateLayer([layer], 'paw', 'paw-copy')
  assert.equal(layers.length, 2)
  assert.equal(layers[1].id, 'paw-copy')
  assert.equal(layers[1].zIndex, 2)
  assert.notEqual(layers[1].x, layer.x)
})

test('timeline dragging preserves duration and stays inside the project', () => {
  assert.deepEqual(moveLayerTiming(layer, -9, 10), { ...layer, startAt: 0, endAt: 3 })
  assert.deepEqual(moveLayerTiming(layer, 20, 10), { ...layer, startAt: 7, endAt: 10 })
})

test('history snapshots cannot be mutated by later edits', () => {
  const history = pushHistory([], [layer])
  const changed = updateLayer([layer], 'paw', { x: 0.9 })
  assert.equal(history[0][0].x, 0.5)
  assert.equal(changed[0].x, 0.9)
})
