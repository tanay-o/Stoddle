// SPDX-License-Identifier: AGPL-3.0-or-later
// Adapted from react-native-vision-camera-barcode-scanner (MIT): see LICENSE-vision-camera.txt.
package com.margelo.nitro.stoddle.barcode

import android.os.SystemClock
import android.util.Size
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import com.margelo.nitro.camera.CameraOrientation
import com.margelo.nitro.camera.HybridCameraOutputSpec
import com.margelo.nitro.camera.MediaType
import com.margelo.nitro.camera.MirrorMode
import com.margelo.nitro.camera.extensions.converters.toSize
import com.margelo.nitro.camera.extensions.surfaceRotation
import com.margelo.nitro.camera.public.NativeCameraOutput
import java.util.concurrent.Executors
import zxingcpp.BarcodeReader

/**
 * Reads every QR code or EAN-13 barcode in view with ZXing, on the phone. Frames are looked at in
 * memory, one at a time, and never kept. Nothing is sent.
 */
class HybridCodeOutput(private val options: CodeReaderOptions) :
  HybridCameraOutputSpec(), ImageAnalysis.Analyzer, NativeCameraOutput {
  override val mediaType = MediaType.VIDEO
  override val mirrorMode = MirrorMode.AUTO
  override var outputOrientation = CameraOrientation.UP
    set(value) {
      field = value
      analysis?.targetRotation = value.surfaceRotation
    }
  override val currentResolution: com.margelo.nitro.camera.Size?
    get() = analysis?.resolutionInfo?.resolution?.toSize()

  private var analysis: ImageAnalysis? = null
  private val executor = Executors.newSingleThreadExecutor()
  private var reportedAt = 0L

  private val reader = BarcodeReader(
    BarcodeReader.Options(
      formats = setOf(
        when (options.format) {
          CodeFormat.QR -> BarcodeReader.Format.QR_CODE
          CodeFormat.ISBN -> BarcodeReader.Format.EAN_13
        }
      ),
      tryHarder = true,
      tryRotate = true,
      tryDownscale = true,
    )
  )

  override fun createUseCase(
    mirrorMode: MirrorMode,
    config: NativeCameraOutput.Config,
  ): NativeCameraOutput.PreparedUseCase {
    // A book's bars are fine: give them more pixels than a QR code needs.
    val wanted = if (options.format == CodeFormat.ISBN) Size(1920, 1080) else Size(1280, 720)
    val resolution = ResolutionSelector.Builder()
      .setResolutionStrategy(
        ResolutionStrategy(wanted, ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)
      )
      .build()
    val useCase = ImageAnalysis.Builder()
      .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_YUV_420_888)
      .setResolutionSelector(resolution)
      .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
      .build()
    return NativeCameraOutput.PreparedUseCase(useCase) {
      analysis = useCase
      useCase.setAnalyzer(executor, this)
    }
  }

  override fun analyze(image: ImageProxy) {
    try {
      image.use {
        val codes = reader.read(it).mapNotNull { code -> code.text }.filter { text -> text.isNotEmpty() }
        val now = SystemClock.elapsedRealtime()
        if (codes.isEmpty() && now - reportedAt < EMPTY_EVERY_MS) return
        reportedAt = now
        val grey = it.planes[0]
        val quality = FrameQuality.of(grey.buffer, grey.rowStride, it.width, it.height)
        options.onFrame(FrameReport(codes.toTypedArray(), quality.sharpness, quality.brightness))
      }
    } catch (error: Exception) {
      options.onError(error.message ?: error.javaClass.simpleName)
    }
  }

  override fun dispose() {
    super.dispose()
    analysis?.clearAnalyzer()
    executor.shutdown()
  }

  private companion object {
    /** How often a frame without a code is reported. */
    const val EMPTY_EVERY_MS = 250L
  }
}
