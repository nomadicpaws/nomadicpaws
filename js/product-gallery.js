for (const gallery of document.querySelectorAll('[data-product-gallery]')) {
  const slides = Array.from(gallery.querySelectorAll('[data-gallery-slide]'))
  if (slides.length < 2) continue
  const controls = gallery.querySelector('[data-gallery-controls]')
  const count = gallery.querySelector('[data-gallery-count]')
  let current = 0
  let touchStart
  controls.hidden = false
  function step(direction) {
    slides[current].hidden = true
    current = (current + direction + slides.length) % slides.length
    const image = slides[current].querySelector('img[data-src]')
    if (image) {
      if (image.dataset.srcset) image.srcset = image.dataset.srcset
      image.src = image.dataset.src
      delete image.dataset.src
      delete image.dataset.srcset
    }
    slides[current].hidden = false
    count.textContent = `${current + 1} / ${slides.length}`
  }
  controls.addEventListener('click', event => {
    const button = event.target.closest('[data-gallery-step]')
    if (button) step(Number(button.dataset.galleryStep))
  })
  gallery.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    step(event.key === 'ArrowRight' ? 1 : -1)
  })
  gallery.addEventListener('touchstart', event => {
    const touch = event.touches.length === 1 ? event.touches[0] : null
    touchStart = touch ? { x: touch.clientX, y: touch.clientY } : null
  }, { passive: true })
  gallery.addEventListener('touchcancel', () => { touchStart = null }, { passive: true })
  gallery.addEventListener('touchend', event => {
    const start = touchStart
    touchStart = null
    if (!start || event.touches.length || event.target.closest('button')) return
    const touch = event.changedTouches[0]
    const x = touch.clientX - start.x
    const y = touch.clientY - start.y
    if (Math.abs(x) >= 42 && Math.abs(x) > Math.abs(y) * 1.4) step(x < 0 ? 1 : -1)
  }, { passive: true })
}
