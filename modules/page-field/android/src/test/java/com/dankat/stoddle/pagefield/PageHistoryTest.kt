// SPDX-License-Identifier: AGPL-3.0-or-later
package com.dankat.stoddle.pagefield

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PageHistoryTest {
  private fun at(text: String, vararg marks: Mark) = Moment(text, marks.toList(), text.length)

  @Test
  fun lettersTypedInOneGoUndoTogether() {
    val history = PageHistory()
    history.typing(at(""), grows = true, at = 1000)
    history.typing(at("a"), grows = true, at = 1100)
    history.typing(at("ab"), grows = true, at = 1200)
    assertEquals(at(""), history.undo(at("abc")))
    assertFalse(history.canUndo)
    assertEquals(at("abc"), history.redo(at("")))
  }

  @Test
  fun aPauseOrDeletingStartsAnotherStep() {
    val history = PageHistory()
    history.typing(at(""), grows = true, at = 1000)
    history.typing(at("one"), grows = true, at = 5000)
    history.typing(at("one two"), grows = false, at = 5100)
    assertEquals(at("one two"), history.undo(at("one tw")))
    assertEquals(at("one"), history.undo(at("one two")))
    assertEquals(at(""), history.undo(at("one")))
    assertNull(history.undo(at("")))
  }

  @Test
  fun aHighlightIsAStepOfItsOwnAmongTheTyping() {
    val history = PageHistory()
    val yellow = Mark(0, 3, "yellow")
    history.typing(at(""), grows = true, at = 1000)
    history.step(at("one"))
    history.typing(at("one", yellow), grows = true, at = 1050)
    assertEquals(at("one", yellow), history.undo(at("one two", yellow)))
    assertEquals(at("one"), history.undo(at("one", yellow)))
    assertEquals(at("one", yellow), history.redo(at("one")))
  }

  @Test
  fun typingAfterAnUndoForgetsWhatWasUndone() {
    val history = PageHistory()
    history.typing(at(""), grows = true, at = 1000)
    history.undo(at("a"))
    assertTrue(history.canRedo)
    history.typing(at(""), grows = true, at = 1100)
    assertFalse(history.canRedo)
    assertEquals(at(""), history.undo(at("b")))
  }
}
