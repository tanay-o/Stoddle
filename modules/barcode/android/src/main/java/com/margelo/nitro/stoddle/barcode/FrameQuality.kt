// SPDX-License-Identifier: AGPL-3.0-or-later
package com.margelo.nitro.stoddle.barcode

import java.nio.ByteBuffer

/** How sharp and how light the middle half of a frame is, from its grey plane. */
internal data class FrameQuality(val sharpness: Double, val brightness: Double) {
  companion object {
    /** Looks at every third pixel: enough to tell blur, and quick. */
    private const val STEP = 3

    /**
     * Sharpness is the variance of the Laplacian: edges make it large, blur makes it small.
     * Brightness is the mean grey, 0 to 1.
     */
    fun of(grey: ByteBuffer, rowStride: Int, width: Int, height: Int): FrameQuality {
      fun at(x: Int, y: Int) = grey.get(y * rowStride + x).toInt() and 0xff
      var count = 0
      var light = 0.0
      var sum = 0.0
      var squares = 0.0
      var y = maxOf(1, height / 4)
      while (y < minOf(height - 1, height * 3 / 4)) {
        var x = maxOf(1, width / 4)
        while (x < minOf(width - 1, width * 3 / 4)) {
          val here = at(x, y)
          val edge = (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1) - 4 * here).toDouble()
          light += here
          sum += edge
          squares += edge * edge
          count++
          x += STEP
        }
        y += STEP
      }
      if (count == 0) return FrameQuality(0.0, 0.0)
      val mean = sum / count
      return FrameQuality(squares / count - mean * mean, light / count / 255)
    }
  }
}
