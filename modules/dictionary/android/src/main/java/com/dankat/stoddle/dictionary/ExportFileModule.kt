// SPDX-License-Identifier: AGPL-3.0-or-later
package com.dankat.stoddle.dictionary

import android.net.Uri
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File

/**
 * Writes an export (0.16.0) to a file in the app's cache, which backups leave out, so the system's
 * Save dialog can copy it where the reader picks; then removes it. Nothing is sent.
 */
class ExportFileModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  override fun getName() = "RCExportFile"

  private fun folder() = File(context.cacheDir, "export")

  @ReactMethod
  fun writeCacheFile(name: String, text: String, promise: Promise) {
    try {
      val dir = folder()
      dir.mkdirs()
      val file = File(dir, name.replace('/', '-').replace(':', '-'))
      file.writeText(text, Charsets.UTF_8)
      promise.resolve(Uri.fromFile(file).toString())
    } catch (error: Exception) {
      promise.reject("E_EXPORT_WRITE", error.message, error)
    }
  }

  @ReactMethod
  fun clearCacheFiles(promise: Promise) {
    folder().deleteRecursively()
    promise.resolve(null)
  }
}
