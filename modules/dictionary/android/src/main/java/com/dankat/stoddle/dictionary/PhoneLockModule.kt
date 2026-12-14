// SPDX-License-Identifier: AGPL-3.0-or-later
package com.dankat.stoddle.dictionary

import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.PowerManager
import android.os.SystemClock
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Notes whether the app went to the background because the phone locked, so the reading timer can
 * count that time. A screen that is off as the app pauses, or goes off at once after, is a lock;
 * a screen that goes off later, after you switched to another app, is not.
 */
class PhoneLockModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context), LifecycleEventListener {
  private var pausedAt = 0L

  private val screenOff = object : BroadcastReceiver() {
    override fun onReceive(received: Context?, intent: Intent?) {
      if (pausedAt != 0L && SystemClock.elapsedRealtime() - pausedAt < AT_ONCE_MS) note(true)
    }
  }

  init {
    context.addLifecycleEventListener(this)
    context.registerReceiver(screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF))
  }

  override fun getName() = "RCPhoneLock"

  private fun preferences() =
    context.getSharedPreferences("rc_phone_lock", Context.MODE_PRIVATE)

  private fun note(locked: Boolean) {
    preferences().edit().putBoolean("locked", locked).apply()
  }

  override fun onHostPause() {
    pausedAt = SystemClock.elapsedRealtime()
    val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    val keyguard = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    note(!power.isInteractive || keyguard.isKeyguardLocked)
  }

  override fun onHostResume() {
    pausedAt = 0L
  }

  override fun onHostDestroy() {}

  override fun invalidate() {
    context.removeLifecycleEventListener(this)
    try {
      context.unregisterReceiver(screenOff)
    } catch (e: IllegalArgumentException) {
      // Already gone.
    }
    super.invalidate()
  }

  @ReactMethod
  fun lockedSinceLeaving(promise: Promise) {
    promise.resolve(preferences().getBoolean("locked", false))
  }

  @ReactMethod
  fun canTellLock(promise: Promise) {
    promise.resolve(true)
  }

  private companion object {
    const val AT_ONCE_MS = 2000L
  }
}
