# SPDX-License-Identifier: AGPL-3.0-or-later
project(StoddleBarcode)
cmake_minimum_required(VERSION 3.9.0)

set(PACKAGE_NAME StoddleBarcode)
set(CMAKE_CXX_STANDARD 20)

add_library(${PACKAGE_NAME} SHARED src/main/cpp/cpp-adapter.cpp)

include(${CMAKE_SOURCE_DIR}/../nitrogen/generated/android/StoddleBarcode+autolinking.cmake)

find_library(LOG_LIB log)
find_package(react-native-vision-camera REQUIRED) # For HybridCameraOutputSpec.

target_link_libraries(
  ${PACKAGE_NAME}
  ${LOG_LIB}
  android
  react-native-vision-camera::VisionCamera
)
