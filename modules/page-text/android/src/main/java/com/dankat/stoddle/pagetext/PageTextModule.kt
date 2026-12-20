// SPDX-License-Identifier: AGPL-3.0-or-later
package com.dankat.stoddle.pagetext

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors

/**
 * Reads a photographed page (1.1). The photo lives in this module's own folder in the app's cache,
 * which backups leave out, and is deleted as soon as it is read. Nothing is sent.
 */
class PageTextModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  // One page at a time, off React's own thread.
  private val worker = Executors.newSingleThreadExecutor()

  override fun getName() = "RCPageText"

  override fun invalidate() {
    worker.shutdown()
    super.invalidate()
  }

  private fun folder() = File(context.cacheDir, "page-scan")

  @ReactMethod
  fun prepare(promise: Promise) = worker.execute {
    val dir = folder()
    dir.deleteRecursively()
    if (dir.mkdirs()) promise.resolve(File(dir, "${UUID.randomUUID()}.jpg").path)
    else promise.reject("E_PAGE_FOLDER", "The page's folder couldn't be made.")
  }

  @ReactMethod
  fun read(path: String, promise: Promise) = worker.execute {
    // Only this folder's own photos: whatever is read here is deleted.
    val file = File(folder(), File(path).name)
    try {
      val lines = readPhoto(file)
      val result = Arguments.createArray()
      for (line in lines) {
        result.pushMap(
          Arguments.createMap().apply {
            putString("text", line.text)
            putDouble("x", line.x.toDouble())
            putDouble("y", line.y.toDouble())
            putDouble("width", line.width.toDouble())
            putDouble("height", line.height.toDouble())
            putDouble("confidence", line.confidence.toDouble())
            putDouble("lean", line.lean.toDouble())
          }
        )
      }
      promise.resolve(result)
    } catch (error: Throwable) {
      // Throwable: a phone short of memory says so, and the photo still goes.
      promise.reject("E_PAGE_READ", error.message, error)
    } finally {
      file.delete()
    }
  }

  private fun readPhoto(file: File): List<ReadLine> {
    val photo = upright(file)
    val page = Picture(IntArray(photo.width * photo.height), photo.width, photo.height)
    photo.getPixels(page.pixels, 0, page.width, 0, 0, page.width, page.height)
    photo.recycle()
    val asset = { name: String -> context.assets.open("page-text/$name").use { it.readBytes() } }
    return PageReader(asset("find.onnx"), asset("read.onnx"), asset("characters.txt")).use {
      it.read(page)
    }
  }

  /** The photo the right way up, no larger than reading needs. */
  private fun upright(file: File): Bitmap {
    val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, size)
    val longest = maxOf(size.outWidth, size.outHeight)
    val options = BitmapFactory.Options()
    while (longest / (options.inSampleSize.coerceAtLeast(1) * 2) >= LONGEST)
      options.inSampleSize = options.inSampleSize.coerceAtLeast(1) * 2
    val photo =
      BitmapFactory.decodeFile(file.path, options) ?: throw IOException("The photo can't be opened.")
    val scale = (LONGEST.toFloat() / maxOf(photo.width, photo.height)).coerceAtMost(1f)
    val turn = Matrix().apply {
      postScale(scale, scale)
      postRotate(
        when (
          ExifInterface(file.path)
            .getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
        ) {
          ExifInterface.ORIENTATION_ROTATE_90 -> 90f
          ExifInterface.ORIENTATION_ROTATE_180 -> 180f
          ExifInterface.ORIENTATION_ROTATE_270 -> 270f
          else -> 0f
        }
      )
    }
    if (turn.isIdentity) return photo
    val turned = Bitmap.createBitmap(photo, 0, 0, photo.width, photo.height, turn, true)
    if (turned !== photo) photo.recycle()
    return turned
  }

  private companion object {
    /** A page's small print is still sharp at this many pixels on the long side. */
    const val LONGEST = 2600
  }
}
