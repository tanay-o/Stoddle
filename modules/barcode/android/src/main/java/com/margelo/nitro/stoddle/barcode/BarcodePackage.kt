// SPDX-License-Identifier: AGPL-3.0-or-later
package com.margelo.nitro.stoddle.barcode

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfoProvider

/** Loads the native library; Nitro makes the reader itself (`CodeReaderFactory`). */
class BarcodePackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? = null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider { HashMap() }

  companion object {
    init {
      StoddleBarcodeOnLoad.initializeNative()
    }
  }
}
