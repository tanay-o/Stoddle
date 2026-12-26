// SPDX-License-Identifier: AGPL-3.0-or-later
package com.dankat.stoddle.pagefield

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.fonts.Font
import android.graphics.fonts.FontFamily
import android.os.Build
import android.os.SystemClock
import android.text.Editable
import android.text.InputType
import android.text.Spanned
import android.text.TextWatcher
import android.text.style.BackgroundColorSpan
import android.util.TypedValue
import android.view.ActionMode
import android.view.Gravity
import android.view.Menu
import android.view.MenuItem
import android.view.accessibility.AccessibilityNodeInfo
import android.view.inputmethod.InputMethodManager
import androidx.appcompat.widget.AppCompatEditText
import androidx.core.widget.TextViewCompat
import org.json.JSONArray
import org.json.JSONObject

/** A highlight in the text, which moves with its words. */
private class MarkSpan(val name: String, colour: Int) : BackgroundColorSpan(colour)

/**
 * The words of a copy's page (1.2, F27) in an EditText: the phone owns them while they are typed.
 * The same as the iPhone's `RCPageField.mm`.
 */
class PageField(context: Context) : AppCompatEditText(context) {
  var firstText = ""
  var firstMarks = ""
  var label = ""
  var fontFamily = ""
  var hindiFamily = ""
  var size = 0f
  var line = 0f
  var ink = ""
  var caret = ""
  var colourNames = emptyList<String>()
  var colourTitles = emptyList<String>()
  var colourValues = emptyList<String>()
  var highlightTitle = ""
  var removeTitle = ""
  var actionIds = emptyList<String>()
  var actionTitles = emptyList<String>()
  var tell: (String, Map<String, Any>) -> Unit = { _, _ -> }

  private val history = PageHistory()
  private var filled = false
  /** The field is putting words back itself, so nothing is kept to undo. */
  private var restoring = false
  private var dressedIn = listOf<Any>()
  private var picking = false

  init {
    background = null
    setPadding(0, 0, 0, 0)
    includeFontPadding = false
    gravity = Gravity.TOP or Gravity.START
    inputType =
      InputType.TYPE_CLASS_TEXT or
        InputType.TYPE_TEXT_FLAG_MULTI_LINE or
        InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or
        InputType.TYPE_TEXT_FLAG_AUTO_CORRECT
    if (Build.VERSION.SDK_INT >= 28) isFallbackLineSpacing = false
    customSelectionActionModeCallback = Actions()
    addTextChangedListener(Watcher())
    setOnFocusChangeListener { _, _ -> tellState() }
  }

  /** After the props: the look, and the first time the words. */
  fun dress() {
    val look = listOf(fontFamily, hindiFamily, size, line, ink, caret)
    if (look != dressedIn) {
      dressedIn = look
      typeface = pageFont()
      setTextSize(TypedValue.COMPLEX_UNIT_DIP, size)
      TextViewCompat.setLineHeight(
        this,
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, line, resources.displayMetrics)
          .toInt(),
      )
      setTextColor(colour(ink))
      val accent = colour(caret)
      highlightColor = Color.argb(70, Color.red(accent), Color.green(accent), Color.blue(accent))
      if (Build.VERSION.SDK_INT >= 29) {
        textCursorDrawable =
          GradientDrawable().apply {
            setColor(accent)
            setSize((2 * resources.displayMetrics.density).toInt(), 0)
          }
        for (handle in listOf(textSelectHandle, textSelectHandleLeft, textSelectHandleRight))
          handle?.setTint(accent)
      }
    }
    if (!filled) {
      filled = true
      restoring = true
      setText(firstText)
      putMarks(marksFrom(firstMarks))
      restoring = false
    }
  }

  /** The page's font, with another behind it for Hindi where Android can (10 and later). */
  private fun pageFont(): Typeface {
    val file = { name: String -> "fonts/$name.ttf" }
    if (Build.VERSION.SDK_INT < 29) return Typeface.createFromAsset(context.assets, file(fontFamily))
    val family = { name: String ->
      FontFamily.Builder(Font.Builder(context.assets, file(name)).build()).build()
    }
    return Typeface.CustomFallbackBuilder(family(fontFamily))
      .addCustomFallback(family(hindiFamily))
      .setSystemFallback("serif")
      .build()
  }

  private fun colour(hex: String) = runCatching { Color.parseColor(hex) }.getOrDefault(Color.BLACK)

  /** React Native lays views out itself, so a field that asks for a new layout gets it here. */
  override fun requestLayout() {
    super.requestLayout()
    post {
      if (width == 0 || height == 0) return@post
      measure(
        MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY),
      )
      layout(left, top, right, bottom)
    }
  }

  override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
    super.onInitializeAccessibilityNodeInfo(info)
    if (label.isNotEmpty()) info.hintText = label
  }

  // Highlights

  private fun marks(): List<Mark> {
    val text = text ?: return emptyList()
    val found =
      text
        .getSpans(0, text.length, MarkSpan::class.java)
        .map { Mark(text.getSpanStart(it), text.getSpanEnd(it), it.name) }
        .filter { it.start < it.end }
        .sortedBy { it.start }
    return found.fold(emptyList()) { list, mark ->
      val last = list.lastOrNull()
      if (last != null && last.end == mark.start && last.colour == mark.colour)
        list.dropLast(1) + last.copy(end = mark.end)
      else list + mark
    }
  }

  private fun putMarks(marks: List<Mark>) {
    val text = text ?: return
    text.getSpans(0, text.length, MarkSpan::class.java).forEach(text::removeSpan)
    marks.forEach { put(it) }
  }

  /** Words typed inside a highlight join it, and those typed at its ends don't. */
  private fun put(mark: Mark) {
    val text = text ?: return
    val at = colourNames.indexOf(mark.colour)
    val end = minOf(mark.end, text.length)
    if (at < 0 || mark.start >= end) return
    val full = colour(colourValues[at])
    val sheer = Color.argb(MARK_ALPHA, Color.red(full), Color.green(full), Color.blue(full))
    text.setSpan(MarkSpan(mark.colour, sheer), mark.start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
  }

  private fun marksFrom(json: String): List<Mark> =
    runCatching {
        val list = JSONArray(json)
        List(list.length()) { i ->
          val mark = list.getJSONObject(i)
          Mark(mark.getInt("start"), mark.getInt("end"), mark.getString("colour"))
        }
      }
      .getOrDefault(emptyList())

  /** Highlights the selected words, or with an empty name takes their highlight off. */
  fun markSelection(name: String) {
    val words = text?.toString() ?: return
    var start = minOf(selectionStart, selectionEnd)
    var end = maxOf(selectionStart, selectionEnd)
    // Not the spaces at either end, which a selection often takes along.
    while (start < end && words[start].isWhitespace()) start++
    while (end > start && words[end - 1].isWhitespace()) end--
    if (start < 0 || start >= end) return
    history.step(moment())
    val kept =
      marks().flatMap { mark ->
        listOf(mark.copy(end = minOf(mark.end, start)), mark.copy(start = maxOf(mark.start, end)))
          .filter { it.start < it.end }
      }
    putMarks(if (name.isEmpty()) kept else kept + Mark(start, end, name))
    setSelection(end)
    tellChange()
  }

  // The menu at the words

  private inner class Actions : ActionMode.Callback {
    override fun onCreateActionMode(mode: ActionMode, menu: Menu): Boolean {
      picking = false
      // After Cut, Copy and Paste, before what other apps add.
      // A sticky note has no highlighter for its words.
      if (colourNames.isNotEmpty())
        menu.add(Menu.NONE, HIGHLIGHT, ORDER, highlightTitle).setShowAsAction(SHOWN)
      menu.add(Menu.NONE, REMOVE, ORDER, removeTitle).setShowAsAction(SHOWN)
      actionTitles.forEachIndexed { i, title ->
        menu.add(Menu.NONE, FIRST_ACTION + i, ORDER, title).setShowAsAction(SHOWN)
      }
      colourTitles.forEachIndexed { i, title ->
        menu
          .add(PENS, FIRST_PEN + i, ORDER, title)
          .setIcon(
            GradientDrawable().apply {
              shape = GradientDrawable.OVAL
              setColor(colour(colourValues[i]))
              val wide = (22 * resources.displayMetrics.density).toInt()
              setSize(wide, wide)
            }
          )
          .setShowAsAction(MenuItem.SHOW_AS_ACTION_ALWAYS)
      }
      return true
    }

    override fun onPrepareActionMode(mode: ActionMode, menu: Menu): Boolean {
      val start = selectionStart
      val end = selectionEnd
      val marked = marks().any { it.start < end && it.end > start }
      for (i in 0 until menu.size()) {
        val item = menu.getItem(i)
        val pen = item.groupId == PENS
        item.isVisible =
          if (picking) pen else !pen && (item.itemId != REMOVE || marked)
      }
      return true
    }

    override fun onActionItemClicked(mode: ActionMode, item: MenuItem): Boolean {
      val id = item.itemId
      when {
        id == HIGHLIGHT -> {
          // The colours take the menu's place.
          picking = true
          mode.invalidate()
          return true
        }
        id == REMOVE -> markSelection("")
        id in FIRST_PEN until FIRST_PEN + colourNames.size ->
          markSelection(colourNames[id - FIRST_PEN])
        id in FIRST_ACTION until FIRST_ACTION + actionIds.size -> tellAction(actionIds[id - FIRST_ACTION])
        else -> return false
      }
      mode.finish()
      return true
    }

    override fun onDestroyActionMode(mode: ActionMode) {
      picking = false
    }
  }

  // Typing

  private inner class Watcher : TextWatcher {
    override fun beforeTextChanged(s: CharSequence, start: Int, count: Int, after: Int) {
      if (!restoring) history.typing(moment(), after >= count, SystemClock.uptimeMillis())
    }

    override fun onTextChanged(s: CharSequence, start: Int, before: Int, count: Int) {}

    override fun afterTextChanged(s: Editable) {
      if (!restoring) tellChange()
    }
  }

  private fun moment() =
    Moment(text?.toString().orEmpty(), marks(), maxOf(0, selectionEnd))

  fun step(back: Boolean) {
    val now = moment()
    val to = (if (back) history.undo(now) else history.redo(now)) ?: return
    restoring = true
    // Only what differs is replaced, so the page doesn't jump.
    val from = now.text
    val same = from.commonPrefixWith(to.text).length
    val tail =
      from.substring(same).commonSuffixWith(to.text.substring(same)).length
    text?.replace(same, from.length - tail, to.text.substring(same, to.text.length - tail))
    putMarks(to.marks)
    setSelection(minOf(to.cursor, to.text.length))
    restoring = false
    keyboard()?.restartInput(this)
    tellChange()
  }

  /** The phone's own undo keys use this history, and pasted words take the page's own look. */
  override fun onTextContextMenuItem(id: Int): Boolean =
    when (id) {
      android.R.id.undo -> true.also { step(back = true) }
      android.R.id.redo -> true.also { step(back = false) }
      android.R.id.paste -> super.onTextContextMenuItem(android.R.id.pasteAsPlainText)
      else -> super.onTextContextMenuItem(id)
    }

  override fun onSelectionChanged(start: Int, end: Int) {
    super.onSelectionChanged(start, end)
    // Called once before this class is ready.
    @Suppress("SENSELESS_COMPARISON") if (history != null && !restoring) tellState()
  }

  private fun keyboard() =
    context.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager

  fun startTyping() {
    requestFocus()
    post { keyboard()?.showSoftInput(this, InputMethodManager.SHOW_IMPLICIT) }
  }

  fun stopTyping() {
    keyboard()?.hideSoftInputFromWindow(windowToken, 0)
    clearFocus()
  }

  // Telling the app

  private fun tellChange() {
    val list = JSONArray()
    for (mark in marks())
      list.put(
        JSONObject().put("start", mark.start).put("end", mark.end).put("colour", mark.colour)
      )
    tell("onFieldChange", mapOf("text" to text?.toString().orEmpty(), "marks" to list.toString()))
    tellState()
  }

  private fun tellState() =
    tell(
      "onFieldState",
      mapOf(
        "start" to maxOf(0, minOf(selectionStart, selectionEnd)),
        "end" to maxOf(0, selectionStart, selectionEnd),
        "focused" to isFocused,
        "canUndo" to history.canUndo,
        "canRedo" to history.canRedo,
      ),
    )

  private fun tellAction(id: String) {
    val start = minOf(selectionStart, selectionEnd)
    val end = maxOf(selectionStart, selectionEnd)
    val words = text?.substring(start, end) ?: return
    tell("onFieldAction", mapOf("id" to id, "text" to words, "start" to start, "end" to end))
  }

  private companion object {
    const val MARK_ALPHA = 191
    const val HIGHLIGHT = 0x5D01
    const val REMOVE = 0x5D02
    const val FIRST_ACTION = 0x5D10
    const val FIRST_PEN = 0x5D30
    const val PENS = 0x5D
    /** Between the phone's Cut, Copy and Paste (up to 6) and its Select All and the rest. */
    const val ORDER = 7
    const val SHOWN = MenuItem.SHOW_AS_ACTION_IF_ROOM or MenuItem.SHOW_AS_ACTION_WITH_TEXT
  }
}
