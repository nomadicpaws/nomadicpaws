export function updateLayer(layers, id, changes) {
  return layers.map((layer) => layer.id === id ? { ...layer, ...changes } : layer)
}

export function removeLayer(layers, id) {
  return layers.filter((layer) => layer.id !== id)
}

export function duplicateLayer(layers, id, nextId) {
  const source = layers.find((layer) => layer.id === id)
  if (!source) return layers
  const highest = Math.max(0, ...layers.map((layer) => Number(layer.zIndex) || 0))
  return [...layers, {
    ...source,
    id: nextId,
    name: `${source.name} copy`,
    x: Math.min(0.95, Math.max(0.05, Number(source.x ?? 0.5) + 0.06)),
    y: Math.min(0.95, Math.max(0.05, Number(source.y ?? 0.5) + 0.04)),
    zIndex: highest + 1,
  }]
}

export function moveLayerTiming(layer, delta, duration) {
  const length = Math.max(0.35, layer.endAt - layer.startAt)
  const startAt = Math.min(Math.max(0, duration - length), Math.max(0, layer.startAt + delta))
  return { ...layer, startAt, endAt: startAt + length }
}

export function pushHistory(history, present, limit = 50) {
  return [...history, present.map((layer) => ({ ...layer }))].slice(-limit)
}
