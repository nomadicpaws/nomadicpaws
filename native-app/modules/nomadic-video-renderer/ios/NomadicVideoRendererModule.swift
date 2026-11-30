import ExpoModulesCore
import AVFoundation
import UIKit

struct NomadicVideoOverlay: Record {
  @Field var text: String = ""
  @Field var imageUri: String = ""
  @Field var fontName: String = ""
  @Field var textColor: String = "#ffffff"
  @Field var accentColor: String = "#111111"
  @Field var startAt: Double = 0
  @Field var endAt: Double = 5
  @Field var animation: String = "Fade"
  @Field var boxed: Bool = false
  @Field var uppercase: Bool = false
  @Field var layout: String = "overlay"
  @Field var x: Double = 0.5
  @Field var y: Double = 0.72
  @Field var scale: Double = 1
  @Field var rotation: Double = 0
  @Field var zIndex: Int = 1
  @Field var fontSize: Double = 42
  @Field var alignment: String = "center"
}

public final class NomadicVideoRendererModule: Module {
  public func definition() -> ModuleDefinition {
    Name("NomadicVideoRenderer")
    Events("onRenderProgress")

    AsyncFunction("render") { (source: String, destination: String, overlays: [NomadicVideoOverlay], trimStart: Double, trimEnd: Double, muted: Bool, cropX: Double, cropY: Double, cropScale: Double, promise: Promise) in
      self.render(source: source, destination: destination, overlays: overlays, trimStart: trimStart, trimEnd: trimEnd, muted: muted, cropX: cropX, cropY: cropY, cropScale: cropScale, promise: promise)
    }
  }

  private func render(source: String, destination: String, overlays: [NomadicVideoOverlay], trimStart: Double, trimEnd: Double, muted: Bool, cropX: Double, cropY: Double, cropScale: Double, promise: Promise) {
    let sourceURL = localURL(source)
    let destinationURL = localURL(destination)
    let asset = AVURLAsset(url: sourceURL)
    guard let sourceVideo = asset.tracks(withMediaType: .video).first else {
      promise.reject("VIDEO_TRACK_MISSING", "This clip does not contain a readable video track.")
      return
    }

    let sourceDuration = asset.duration.seconds
    let safeStart = min(max(0, trimStart), max(0, sourceDuration - 0.1))
    let requestedEnd = trimEnd > safeStart ? trimEnd : sourceDuration
    let safeEnd = min(max(safeStart + 0.1, requestedEnd), sourceDuration)
    let sourceRange = CMTimeRange(
      start: CMTime(seconds: safeStart, preferredTimescale: 600),
      duration: CMTime(seconds: safeEnd - safeStart, preferredTimescale: 600)
    )
    let composition = AVMutableComposition()
    guard let videoTrack = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else {
      promise.reject("VIDEO_COMPOSITION_FAILED", "The iPhone could not prepare this video.")
      return
    }
    do {
      try videoTrack.insertTimeRange(sourceRange, of: sourceVideo, at: .zero)
      if !muted, let sourceAudio = asset.tracks(withMediaType: .audio).first,
         let audioTrack = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) {
        try audioTrack.insertTimeRange(sourceRange, of: sourceAudio, at: .zero)
      }
    } catch {
      promise.reject("VIDEO_READ_FAILED", "The selected video could not be prepared: \(error.localizedDescription)")
      return
    }

    let outputSize = CGSize(width: 1080, height: 1920)
    let videoComposition = AVMutableVideoComposition()
    videoComposition.renderSize = outputSize
    videoComposition.frameDuration = CMTime(value: 1, timescale: 30)
    let instruction = AVMutableVideoCompositionInstruction()
    instruction.timeRange = CMTimeRange(start: .zero, duration: composition.duration)
    let layerInstruction = AVMutableVideoCompositionLayerInstruction(assetTrack: videoTrack)
    layerInstruction.setTransform(aspectFillTransform(track: sourceVideo, outputSize: outputSize, cropX: cropX, cropY: cropY, cropScale: cropScale), at: .zero)
    instruction.layerInstructions = [layerInstruction]
    videoComposition.instructions = [instruction]

    let parent = CALayer()
    parent.frame = CGRect(origin: .zero, size: outputSize)
    parent.isGeometryFlipped = true
    let videoLayer = CALayer()
    videoLayer.frame = parent.frame
    parent.addSublayer(videoLayer)
    overlays.sorted { $0.zIndex < $1.zIndex }.forEach { addOverlay($0, to: parent, duration: composition.duration.seconds, outputSize: outputSize) }
    videoComposition.animationTool = AVVideoCompositionCoreAnimationTool(postProcessingAsVideoLayer: videoLayer, in: parent)

    try? FileManager.default.removeItem(at: destinationURL)
    guard let exporter = AVAssetExportSession(asset: composition, presetName: AVAssetExportPreset1920x1080) else {
      promise.reject("VIDEO_EXPORT_UNAVAILABLE", "The iPhone could not start the finished video.")
      return
    }
    exporter.outputURL = destinationURL
    exporter.outputFileType = .mp4
    exporter.shouldOptimizeForNetworkUse = true
    exporter.videoComposition = videoComposition
    sendEvent("onRenderProgress", ["progress": 0.08, "stage": "Preparing your video"])

    let timer = DispatchSource.makeTimerSource(queue: .main)
    timer.schedule(deadline: .now() + 0.2, repeating: 0.25)
    timer.setEventHandler { [weak self, weak exporter] in
      guard let self, let exporter else { return }
      self.sendEvent("onRenderProgress", ["progress": Double(exporter.progress), "stage": "Rendering overlays"])
    }
    timer.resume()
    exporter.exportAsynchronously { [weak self] in
      timer.cancel()
      DispatchQueue.main.async {
        switch exporter.status {
        case .completed:
          self?.sendEvent("onRenderProgress", ["progress": 1.0, "stage": "Finished"])
          promise.resolve(destinationURL.absoluteString)
        case .cancelled:
          promise.reject("VIDEO_EXPORT_CANCELLED", "The video export was cancelled.")
        default:
          let detail = exporter.error?.localizedDescription ?? "Unknown export error"
          promise.reject("VIDEO_EXPORT_FAILED", "The finished video could not be created: \(detail)")
        }
      }
    }
  }

  private func localURL(_ value: String) -> URL {
    if value.hasPrefix("file://"), let url = URL(string: value) { return url }
    return URL(fileURLWithPath: value)
  }

  private func aspectFillTransform(track: AVAssetTrack, outputSize: CGSize, cropX: Double, cropY: Double, cropScale: Double) -> CGAffineTransform {
    let transformed = CGRect(origin: .zero, size: track.naturalSize).applying(track.preferredTransform)
    let orientedSize = CGSize(width: abs(transformed.width), height: abs(transformed.height))
    let safeCropScale = min(3.0, max(1.0, cropScale))
    let scale = max(outputSize.width / orientedSize.width, outputSize.height / orientedSize.height) * safeCropScale
    let scaled = CGSize(width: orientedSize.width * scale, height: orientedSize.height * scale)
    let overflowX = max(0, scaled.width - outputSize.width)
    let overflowY = max(0, scaled.height - outputSize.height)
    let offsetX = (outputSize.width - scaled.width) / 2 + min(1, max(-1, cropX)) * overflowX / 2
    let offsetY = (outputSize.height - scaled.height) / 2 + min(1, max(-1, cropY)) * overflowY / 2
    return track.preferredTransform
      .concatenating(CGAffineTransform(translationX: -transformed.origin.x, y: -transformed.origin.y))
      .concatenating(CGAffineTransform(scaleX: scale, y: scale))
      .concatenating(CGAffineTransform(translationX: offsetX / scale, y: offsetY / scale))
  }

  private func addOverlay(_ overlay: NomadicVideoOverlay, to parent: CALayer, duration: Double, outputSize: CGSize) {
    let requestedStart = overlay.startAt < 0 ? duration + overlay.startAt : overlay.startAt
    let requestedEnd = overlay.endAt < 0 ? duration + overlay.endAt : overlay.endAt
    let start = max(0, requestedStart)
    let end = min(max(start + 0.1, requestedEnd), max(duration, start + 0.1))
    let visibleDuration = end - start
    let isEndCredit = overlay.layout == "end-credit"
    let isSticker = overlay.layout == "sticker"
    let safeScale = min(2.5, max(0.35, overlay.scale))
    let baseSize = isSticker ? CGSize(width: 240, height: 240) : CGSize(width: 850, height: 300)
    let layerSize = CGSize(width: baseSize.width * safeScale, height: baseSize.height * safeScale)
    let centerX = min(0.96, max(0.04, overlay.x)) * outputSize.width
    let centerY = min(0.96, max(0.04, overlay.y)) * outputSize.height
    let frame = isEndCredit
      ? CGRect(origin: .zero, size: outputSize)
      : CGRect(x: centerX - layerSize.width / 2, y: centerY - layerSize.height / 2, width: layerSize.width, height: layerSize.height)
    let container = CALayer()
    container.frame = frame
    container.opacity = 0
    container.cornerRadius = isEndCredit ? 0 : 28
    if !isEndCredit { container.setAffineTransform(CGAffineTransform(rotationAngle: CGFloat(overlay.rotation * .pi / 180))) }
    if overlay.boxed { container.backgroundColor = color(overlay.accentColor).withAlphaComponent(isEndCredit ? 0.96 : 1.0).cgColor }
    if isEndCredit {
      container.borderWidth = 0
    }
    parent.addSublayer(container)

    let fullText = overlay.uppercase ? overlay.text.uppercased() : overlay.text
    let textLayer = CATextLayer()
    textLayer.frame = CGRect(x: 24, y: 22, width: frame.width - 48, height: frame.height - 44)
    textLayer.alignmentMode = overlay.alignment == "left" ? .left : overlay.alignment == "right" ? .right : .center
    textLayer.isWrapped = true
    textLayer.contentsScale = 3
    let font = isSticker
      ? (UIFont(name: "AppleColorEmoji", size: CGFloat(max(44, overlay.fontSize * 4.5 * safeScale))) ?? UIFont.systemFont(ofSize: CGFloat(max(44, overlay.fontSize * 4.5 * safeScale))))
      : (UIFont(name: overlay.fontName, size: CGFloat(max(28, overlay.fontSize * 4.5 * safeScale))) ?? UIFont.systemFont(ofSize: CGFloat(max(28, overlay.fontSize * 4.5 * safeScale)), weight: .heavy))
    let strokeWidth = overlay.boxed || isSticker ? 0 : -3.0
    func attributed(_ value: String) -> NSAttributedString {
      NSAttributedString(string: value, attributes: [
        .font: font,
        .foregroundColor: color(overlay.textColor),
        .strokeColor: color(overlay.accentColor),
        .strokeWidth: strokeWidth,
      ])
    }
    if isEndCredit {
      if !overlay.imageUri.isEmpty,
         let image = UIImage(contentsOfFile: localURL(overlay.imageUri).path)?.cgImage {
        let imageLayer = CALayer()
        imageLayer.frame = CGRect(x: (frame.width - 170) / 2, y: frame.height * 0.25, width: 170, height: 170)
        imageLayer.cornerRadius = 36
        imageLayer.masksToBounds = true
        imageLayer.contents = image
        imageLayer.contentsGravity = .resizeAspectFill
        imageLayer.contentsScale = 3
        container.addSublayer(imageLayer)
      }
      addCreditText("NOMADIC PAWS", to: container, frame: CGRect(x: 40, y: frame.height * 0.36, width: frame.width - 80, height: 76), font: UIFont(name: "AvenirNext-Heavy", size: 48) ?? UIFont.systemFont(ofSize: 48, weight: .heavy), color: color(overlay.textColor), spacing: 3)
      addCreditText("Adventure Together", to: container, frame: CGRect(x: 40, y: frame.height * 0.41, width: frame.width - 80, height: 64), font: UIFont(name: "Georgia-Italic", size: 38) ?? UIFont.italicSystemFont(ofSize: 38), color: color("#f3c7a8"), spacing: 0)
      let rule = CALayer()
      rule.frame = CGRect(x: frame.width * 0.38, y: frame.height * 0.47, width: frame.width * 0.24, height: 3)
      rule.backgroundColor = color("#c1734b").cgColor
      rule.cornerRadius = 2
      container.addSublayer(rule)
      addCreditText("🐾  @nomadicpawstv", to: container, frame: CGRect(x: 40, y: frame.height * 0.49, width: frame.width - 80, height: 58), font: UIFont(name: "AvenirNext-DemiBold", size: 31) ?? UIFont.systemFont(ofSize: 31, weight: .semibold), color: color(overlay.textColor), spacing: 1)
      let approval = CALayer()
      approval.frame = CGRect(x: (frame.width - 270) / 2, y: frame.height * 0.55, width: 270, height: 54)
      approval.cornerRadius = 27
      approval.backgroundColor = color("#c1734b").cgColor
      container.addSublayer(approval)
      addCreditText("CHEETO APPROVED", to: approval, frame: approval.bounds, font: UIFont(name: "AvenirNext-Heavy", size: 20) ?? UIFont.systemFont(ofSize: 20, weight: .heavy), color: color("#fff4df"), spacing: 2)
    } else {
      textLayer.string = overlay.imageUri.isEmpty ? attributed(fullText) : attributed("")
      container.addSublayer(textLayer)
      if !overlay.imageUri.isEmpty,
         let image = UIImage(contentsOfFile: localURL(overlay.imageUri).path)?.cgImage {
        let imageLayer = CALayer()
        imageLayer.frame = CGRect(x: 24, y: 8, width: frame.width - 48, height: frame.height - 16)
        imageLayer.contents = image
        imageLayer.contentsGravity = .resizeAspect
        imageLayer.contentsScale = 3
        container.addSublayer(imageLayer)
      }
    }

    let visibility = CAKeyframeAnimation(keyPath: "opacity")
    visibility.values = [0, 1, 1, 0]
    visibility.keyTimes = [0, NSNumber(value: start / max(duration, 0.1)), NSNumber(value: end / max(duration, 0.1)), 1]
    visibility.duration = max(duration, 0.1)
    visibility.isRemovedOnCompletion = false
    visibility.fillMode = .both
    container.add(visibility, forKey: "visibility")

    if overlay.animation == "Fade" {
      let fade = CABasicAnimation(keyPath: "opacity")
      fade.fromValue = 0
      fade.toValue = 1
      fade.beginTime = AVCoreAnimationBeginTimeAtZero + start
      fade.duration = min(0.8, visibleDuration)
      fade.fillMode = .both
      fade.isRemovedOnCompletion = false
      container.add(fade, forKey: "entrance")
    } else if overlay.animation == "Pop" {
      let pop = CAKeyframeAnimation(keyPath: "transform.scale")
      pop.values = [0.55, 1.08, 1]
      pop.keyTimes = [0, 0.72, 1]
      pop.beginTime = AVCoreAnimationBeginTimeAtZero + start
      pop.duration = min(0.55, visibleDuration)
      pop.fillMode = .both
      pop.isRemovedOnCompletion = false
      container.add(pop, forKey: "entrance")
    } else if overlay.animation == "Slide up" {
      let slide = CABasicAnimation(keyPath: "transform.translation.y")
      slide.fromValue = 120
      slide.toValue = 0
      slide.beginTime = AVCoreAnimationBeginTimeAtZero + start
      slide.duration = min(0.65, visibleDuration)
      slide.timingFunction = CAMediaTimingFunction(name: .easeOut)
      slide.fillMode = .both
      slide.isRemovedOnCompletion = false
      container.add(slide, forKey: "entrance")
    } else if overlay.animation == "Bounce" {
      let bounce = CAKeyframeAnimation(keyPath: "transform.scale")
      bounce.values = [0.35, 1.16, 0.92, 1.05, 1]
      bounce.keyTimes = [0, 0.48, 0.68, 0.84, 1]
      bounce.beginTime = AVCoreAnimationBeginTimeAtZero + start
      bounce.duration = min(0.8, visibleDuration)
      bounce.fillMode = .both
      bounce.isRemovedOnCompletion = false
      container.add(bounce, forKey: "entrance")
    } else if overlay.animation == "Zoom" {
      let zoom = CABasicAnimation(keyPath: "transform.scale")
      zoom.fromValue = 0.82
      zoom.toValue = 1
      zoom.beginTime = AVCoreAnimationBeginTimeAtZero + start
      zoom.duration = min(1.2, visibleDuration)
      zoom.timingFunction = CAMediaTimingFunction(name: .easeOut)
      zoom.fillMode = .both
      zoom.isRemovedOnCompletion = false
      container.add(zoom, forKey: "entrance")
    } else if overlay.animation == "Wiggle" {
      let wiggle = CAKeyframeAnimation(keyPath: "transform.rotation.z")
      wiggle.values = [-0.06, 0.06, -0.045, 0.035, 0]
      wiggle.keyTimes = [0, 0.25, 0.5, 0.75, 1]
      wiggle.beginTime = AVCoreAnimationBeginTimeAtZero + start
      wiggle.duration = min(0.7, visibleDuration)
      wiggle.fillMode = .both
      wiggle.isRemovedOnCompletion = false
      container.add(wiggle, forKey: "entrance")
    } else if overlay.animation == "Flicker" {
      let flicker = CAKeyframeAnimation(keyPath: "opacity")
      flicker.values = [0, 1, 0.15, 1, 0.3, 1]
      flicker.beginTime = AVCoreAnimationBeginTimeAtZero + start
      flicker.duration = min(0.75, visibleDuration)
      flicker.fillMode = .both
      flicker.isRemovedOnCompletion = false
      container.add(flicker, forKey: "entrance")
    } else if overlay.animation == "Typewriter" || overlay.animation == "Word by word" {
      let pieces = overlay.animation == "Word by word" ? fullText.split(separator: " ").map(String.init) : fullText.map(String.init)
      let strings: [NSAttributedString] = pieces.indices.map { index in
        attributed(overlay.animation == "Word by word" ? pieces[0...index].joined(separator: " ") : pieces[0...index].joined())
      }
      let reveal = CAKeyframeAnimation(keyPath: "string")
      reveal.values = strings
      reveal.calculationMode = .discrete
      reveal.beginTime = AVCoreAnimationBeginTimeAtZero + start
      reveal.duration = min(max(0.45, visibleDuration * 0.55), visibleDuration)
      reveal.fillMode = .both
      reveal.isRemovedOnCompletion = false
      textLayer.add(reveal, forKey: "reveal")
    }
  }

  private func addCreditText(_ value: String, to parent: CALayer, frame: CGRect, font: UIFont, color: UIColor, spacing: CGFloat) {
    let layer = CATextLayer()
    layer.frame = frame
    layer.alignmentMode = .center
    layer.contentsScale = 3
    layer.string = NSAttributedString(string: value, attributes: [
      .font: font,
      .foregroundColor: color,
      .kern: spacing,
    ])
    parent.addSublayer(layer)
  }

  private func color(_ hex: String) -> UIColor {
    let clean = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
    var value: UInt64 = 0
    Scanner(string: clean).scanHexInt64(&value)
    guard clean.count == 6 else { return .white }
    return UIColor(red: CGFloat((value >> 16) & 0xff) / 255, green: CGFloat((value >> 8) & 0xff) / 255, blue: CGFloat(value & 0xff) / 255, alpha: 1)
  }
}
