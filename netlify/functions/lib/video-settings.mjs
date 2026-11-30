const statuses = ['Draft', 'Ready', 'Handed Off', 'Posted']
const people = ['Katie', 'Trinitie']
const platforms = ['Instagram Reels', 'TikTok', 'YouTube Shorts']
const animations = ['None', 'Typewriter', 'Word by word', 'Flicker', 'Fade', 'Pop', 'Slide up', 'Bounce', 'Wiggle', 'Zoom']

function validOverlay(item = {}) {
  return typeof item.id === 'string' && item.id.length <= 100
    && typeof item.presetId === 'string' && item.presetId.length <= 100
    && typeof item.name === 'string' && item.name.length <= 100
    && typeof item.fontId === 'string' && item.fontId.length <= 100
    && typeof item.fontName === 'string' && item.fontName.length <= 100
    && typeof item.fontFamily === 'string' && item.fontFamily.length <= 100
    && typeof item.text === 'string' && item.text.length <= 500
    && /^#[0-9a-f]{6}$/i.test(String(item.textColor || ''))
    && /^#[0-9a-f]{6}$/i.test(String(item.accentColor || ''))
    && Number.isFinite(Number(item.startAt)) && Number(item.startAt) >= 0 && Number(item.startAt) <= 300
    && Number.isFinite(Number(item.endAt)) && Number(item.endAt) > Number(item.startAt) && Number(item.endAt) <= 300
    && animations.includes(item.animation)
    && typeof item.boxed === 'boolean'
    && typeof item.uppercase === 'boolean'
    && (item.type === undefined || ['text', 'sticker', 'caption'].includes(item.type))
    && (item.x === undefined || (Number.isFinite(Number(item.x)) && Number(item.x) >= 0 && Number(item.x) <= 1))
    && (item.y === undefined || (Number.isFinite(Number(item.y)) && Number(item.y) >= 0 && Number(item.y) <= 1))
    && (item.scale === undefined || (Number.isFinite(Number(item.scale)) && Number(item.scale) >= 0.25 && Number(item.scale) <= 3))
    && (item.rotation === undefined || (Number.isFinite(Number(item.rotation)) && Number(item.rotation) >= -720 && Number(item.rotation) <= 720))
    && (item.zIndex === undefined || (Number.isInteger(Number(item.zIndex)) && Number(item.zIndex) >= 0 && Number(item.zIndex) <= 100))
    && (item.fontSize === undefined || (Number.isFinite(Number(item.fontSize)) && Number(item.fontSize) >= 18 && Number(item.fontSize) <= 120))
    && (item.alignment === undefined || ['left', 'center', 'right'].includes(item.alignment))
}

export function validVideoProject(input = {}) {
  return (!input.id || (typeof input.id === 'string' && /^[0-9a-f-]{36}$/i.test(input.id)))
    && typeof input.title === 'string' && input.title.trim().length > 0 && input.title.trim().length <= 160
    && (!input.mediaId || (typeof input.mediaId === 'string' && /^[0-9a-f-]{36}$/i.test(input.mediaId)))
    && typeof (input.sourceStorySlug || '') === 'string' && String(input.sourceStorySlug || '').length <= 180
    && Array.isArray(input.platforms) && input.platforms.length <= platforms.length && input.platforms.every(item => platforms.includes(item))
    && Array.isArray(input.overlays) && input.overlays.length <= 30 && input.overlays.every(validOverlay)
    && input.currentOverlay && typeof input.currentOverlay === 'object'
    && typeof input.currentOverlay.text === 'string' && input.currentOverlay.text.length <= 500
    && animations.includes(input.currentOverlay.animation)
    && statuses.includes(input.status)
    && people.includes(input.assignedTo)
}
