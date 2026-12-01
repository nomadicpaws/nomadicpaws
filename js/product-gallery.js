for (const gallery of document.querySelectorAll('[data-product-gallery]')) {
  const slides = Array.from(gallery.querySelectorAll('[data-gallery-slide]'))
  if (slides.length < 2) continue
  const controls = gallery.querySelector('[data-gallery-controls]')
  const count = gallery.querySelector('[data-gallery-count]')
  let current = 0
  controls.hidden = false
  controls.addEventListener('click', event => {
    const button = event.target.closest('[data-gallery-step]')
    if (!button) return
    slides[current].hidden = true
    current = (current + Number(button.dataset.galleryStep) + slides.length) % slides.length
    const image = slides[current].querySelector('img[data-src]')
    if (image) {
      if (image.dataset.srcset) image.srcset = image.dataset.srcset
      image.src = image.dataset.src
      delete image.dataset.src
      delete image.dataset.srcset
    }
    slides[current].hidden = false
    count.textContent = `${current + 1} / ${slides.length}`
  })
}
