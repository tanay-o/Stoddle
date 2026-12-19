// SPDX-License-Identifier: AGPL-3.0-or-later
package com.margelo.nitro.stoddle.barcode

import androidx.annotation.Keep
import com.facebook.proguard.annotations.DoNotStrip
import com.margelo.nitro.camera.HybridCameraOutputSpec

@DoNotStrip
@Keep
class HybridCodeReaderFactory : HybridCodeReaderFactorySpec() {
  @DoNotStrip
  @Keep
  override fun createOutput(options: CodeReaderOptions): HybridCameraOutputSpec =
    HybridCodeOutput(options)
}
