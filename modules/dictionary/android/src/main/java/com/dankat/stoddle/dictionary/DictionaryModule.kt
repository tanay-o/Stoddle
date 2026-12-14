// SPDX-License-Identifier: AGPL-3.0-or-later
package com.dankat.stoddle.dictionary

import android.content.Intent
import android.net.Uri
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Hands a word to a dictionary app already on the phone (PROCESS_TEXT), and opens a web page in
 * the phone's browser. The app itself sends nothing.
 */
class DictionaryModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "RCDictionary"

  private fun processText(term: String) =
    Intent(Intent.ACTION_PROCESS_TEXT).apply {
      type = "text/plain"
      putExtra(Intent.EXTRA_PROCESS_TEXT, term)
      putExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, true)
    }

  @ReactMethod
  fun hasDefinition(term: String, promise: Promise) {
    val pm = reactApplicationContext.packageManager
    promise.resolve(pm.queryIntentActivities(processText(term), 0).isNotEmpty())
  }

  @ReactMethod
  fun define(term: String, promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.resolve(false)
      return
    }
    try {
      activity.startActivity(Intent.createChooser(processText(term), null))
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openWeb(url: String, promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.resolve(false)
      return
    }
    try {
      activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }
}
