// SPDX-License-Identifier: AGPL-3.0-or-later
package com.dankat.stoddle.pagefield

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event
import com.facebook.react.viewmanagers.StoddlePageFieldManagerDelegate
import com.facebook.react.viewmanagers.StoddlePageFieldManagerInterface

/** Hands the page field (1.2, F27) its props and commands, and its events back to the app. */
class PageFieldManager :
  SimpleViewManager<PageField>(), StoddlePageFieldManagerInterface<PageField> {
  private val delegate = StoddlePageFieldManagerDelegate(this)

  override fun getDelegate() = delegate

  override fun getName() = "StoddlePageField"

  override fun createViewInstance(context: ThemedReactContext) = PageField(context)

  override fun addEventEmitters(context: ThemedReactContext, view: PageField) {
    super.addEventEmitters(context, view)
    val surface = UIManagerHelper.getSurfaceId(context)
    view.tell = { name, body ->
      UIManagerHelper.getEventDispatcherForReactTag(context, view.id)
        ?.dispatchEvent(FieldEvent(surface, view.id, name, Arguments.makeNativeMap(body)))
    }
  }

  override fun onAfterUpdateTransaction(view: PageField) {
    super.onAfterUpdateTransaction(view)
    view.dress()
  }

  override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> =
    listOf("onFieldChange", "onFieldState", "onFieldAction").associate {
      "top" + it.removePrefix("on") to mapOf("registrationName" to it)
    }

  override fun setInitialText(view: PageField, value: String?) {
    view.firstText = value.orEmpty()
  }

  override fun setInitialMarks(view: PageField, value: String?) {
    view.firstMarks = value.orEmpty()
  }

  override fun setLabel(view: PageField, value: String?) {
    view.contentDescription = null
    view.label = value.orEmpty()
  }

  override fun setFontFamily(view: PageField, value: String?) {
    view.fontFamily = value.orEmpty()
  }

  override fun setHindiFamily(view: PageField, value: String?) {
    view.hindiFamily = value.orEmpty()
  }

  override fun setFontSize(view: PageField, value: Float) {
    view.size = value
  }

  override fun setLineHeight(view: PageField, value: Float) {
    view.line = value
  }

  override fun setInk(view: PageField, value: String?) {
    view.ink = value.orEmpty()
  }

  override fun setCaret(view: PageField, value: String?) {
    view.caret = value.orEmpty()
  }

  override fun setColourNames(view: PageField, value: ReadableArray?) {
    view.colourNames = strings(value)
  }

  override fun setColourTitles(view: PageField, value: ReadableArray?) {
    view.colourTitles = strings(value)
  }

  override fun setColourValues(view: PageField, value: ReadableArray?) {
    view.colourValues = strings(value)
  }

  override fun setHighlightTitle(view: PageField, value: String?) {
    view.highlightTitle = value.orEmpty()
  }

  override fun setRemoveTitle(view: PageField, value: String?) {
    view.removeTitle = value.orEmpty()
  }

  override fun setActionIds(view: PageField, value: ReadableArray?) {
    view.actionIds = strings(value)
  }

  override fun setActionTitles(view: PageField, value: ReadableArray?) {
    view.actionTitles = strings(value)
  }

  override fun focusField(view: PageField) = view.startTyping()

  override fun blurField(view: PageField) = view.stopTyping()

  override fun undo(view: PageField) = view.step(back = true)

  override fun redo(view: PageField) = view.step(back = false)

  override fun highlight(view: PageField, colour: String) = view.markSelection(colour)

  private fun strings(value: ReadableArray?): List<String> =
    value?.toArrayList()?.map { it.toString() }.orEmpty()
}

private class FieldEvent(
  surface: Int,
  view: Int,
  private val name: String,
  private val body: WritableMap,
) : Event<FieldEvent>(surface, view) {
  override fun getEventName() = "top" + name.removePrefix("on")

  override fun canCoalesce() = false

  override fun getEventData() = body
}
