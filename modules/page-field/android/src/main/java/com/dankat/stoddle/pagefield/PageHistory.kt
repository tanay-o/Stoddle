// SPDX-License-Identifier: AGPL-3.0-or-later
package com.dankat.stoddle.pagefield

/** A highlight: where it starts and ends in the text, and its colour's name. */
data class Mark(val start: Int, val end: Int, val colour: String)

/** A page's words at one moment. */
data class Moment(val text: String, val marks: List<Mark>, val cursor: Int)

/**
 * Undo and redo for the page field. Android keeps an undo history of its own, but it knows nothing
 * of highlights and doesn't say whether there is anything to undo.
 */
class PageHistory {
  private val past = ArrayDeque<Moment>()
  private val future = ArrayDeque<Moment>()
  private var lastTyped = 0L
  private var lastGrew = true

  val canUndo get() = past.isNotEmpty()
  val canRedo get() = future.isNotEmpty()

  /** Call before the words change by typing. Letters typed in one go undo together. */
  fun typing(now: Moment, grows: Boolean, at: Long) {
    if (past.isEmpty() || future.isNotEmpty() || grows != lastGrew || at - lastTyped > PAUSE) keep(now)
    lastTyped = at
    lastGrew = grows
  }

  /** Call before a change that is a step of its own, such as a highlight. */
  fun step(now: Moment) {
    keep(now)
    lastTyped = 0L
  }

  fun undo(now: Moment): Moment? = swap(past, future, now)

  fun redo(now: Moment): Moment? = swap(future, past, now)

  private fun swap(from: ArrayDeque<Moment>, to: ArrayDeque<Moment>, now: Moment): Moment? {
    val moment = from.removeLastOrNull() ?: return null
    to.addLast(now)
    lastTyped = 0L
    return moment
  }

  private fun keep(now: Moment) {
    future.clear()
    past.addLast(now)
    if (past.size > MOST) past.removeFirst()
  }

  private companion object {
    const val PAUSE = 900L
    const val MOST = 200
  }
}
