// SPDX-License-Identifier: AGPL-3.0-or-later
#include "StoddleBarcodeOnLoad.hpp"
#include <fbjni/fbjni.h>
#include <jni.h>

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM* vm, void*) {
  return facebook::jni::initialize(vm, []() { margelo::nitro::stoddle::barcode::registerAllNatives(); });
}
