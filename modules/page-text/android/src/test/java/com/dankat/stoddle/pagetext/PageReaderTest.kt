// SPDX-License-Identifier: AGPL-3.0-or-later
package com.dankat.stoddle.pagetext

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The real models on two made-up pages, photographed badly: curved, leaning, dim and blurred. */
class PageReaderTest {
  @Test
  fun `reads an English page and its number`() = reads("en", "47", mistakes = 0.02)

  @Test
  fun `reads a Hindi page and its number`() = reads("hi", "१२३", mistakes = 0.08)

  @Test
  fun `a page photographed sideways or upside down is turned first`() {
    val page = picture(resource("en.jpg"))
    reader().use { reader ->
      val upright = reader.read(page).sortedBy { it.y + it.height / 2 }.map { it.text }
      for (quarters in 1..3) {
        val lines = reader.read(page.turned(quarters)).sortedBy { it.y + it.height / 2 }
        assertEquals("turned $quarters", "47", lines.last().text)
        assertEquals("turned $quarters", upright.size, lines.size)
      }
    }
  }

  @Test
  fun `an empty page has no lines`() {
    val blank = Picture(IntArray(900 * 1200) { 0xffeeeeee.toInt() }, 900, 1200)
    reader().use { assertEquals(emptyList<ReadLine>(), it.read(blank)) }
  }

  @Test
  fun `touching pixels are one box, with the way it leans`() {
    val likely = FloatArray(100 * 60)
    for (x in 10 until 90) for (y in 0 until 6) likely[(20 + x / 8 + y) * 100 + x] = 0.9f
    val box = PageReader.groups(likely, 100, 60).single()
    assertEquals(50f, box.x, 1.5f)
    assertEquals(0.124f, box.alongY / box.alongX, 0.02f)
  }

  @Test
  fun `a line that curves towards the fold keeps its own thickness`() {
    val likely = FloatArray(240 * 60)
    for (x in 20 until 220) {
      val down = (x - 120) * (x - 120) / 400
      for (y in 0 until 6) likely[(10 + down + y) * 240 + x] = 0.9f
    }
    val box = PageReader.groups(likely, 240, 60).single()
    // Straight round the whole curve it would be 15 or more.
    assertTrue("${box.halfThickness}", box.halfThickness < 10)
  }

  /**
   * Compares photos of real pages: `STODDLE_PAGES=<folder of JPEGs>`. Writes what was read beside
   * each, as `<photo>.android.txt`. Does nothing without the folder.
   */
  @Test
  fun `reads the folder it is given`() {
    val folder = System.getenv("STODDLE_PAGES") ?: return
    val photos = File(folder).listFiles { file -> file.extension.lowercase() in setOf("jpg", "jpeg") }
    reader().use { reader ->
      for (photo in photos.orEmpty().sorted()) {
        val start = System.nanoTime()
        val lines = reader.read(picture(photo.readBytes())).sortedBy { it.y + it.height / 2 }
        val took = (System.nanoTime() - start) / 1_000_000
        File("$photo.android.txt").writeText(
          "$took ms on this computer\n" +
            lines.joinToString("\n") {
              "%.3f %.3f %.3f %.3f %.2f %.3f %s"
                .format(it.x, it.y, it.width, it.height, it.confidence, it.lean, it.text)
            }
        )
      }
    }
  }

  private fun reads(name: String, number: String, mistakes: Double) {
    val lines =
      reader().use { it.read(picture(resource("$name.jpg"))) }.sortedBy { it.y + it.height / 2 }
    assertEquals(number, lines.last().text)
    assertTrue("the number is at the foot", lines.last().y > 0.8)
    val wanted = plain(resource("$name.txt").toString(Charsets.UTF_8))
    var read = ""
    for (line in lines.dropLast(1))
      read = if (read.endsWith("-")) read.dropLast(1) + line.text else "$read ${line.text}"
    val wrong = distance(plain(read), wanted).toDouble() / wanted.length
    assertTrue("%.1f%% wrong: %s".format(wrong * 100, read), wrong <= mistakes)
  }

  private fun plain(text: String) =
    text.replace(Regex("[“”]"), "\"").replace('’', '\'').replace(Regex("\\s+"), " ").trim()

  /** How many letters to change to turn one text into the other. */
  private fun distance(a: String, b: String): Int {
    var row = IntArray(b.length + 1) { it }
    for (i in a.indices) {
      val next = IntArray(b.length + 1)
      next[0] = i + 1
      for (j in b.indices)
        next[j + 1] = minOf(next[j] + 1, row[j + 1] + 1, row[j] + if (a[i] == b[j]) 0 else 1)
      row = next
    }
    return row[b.length]
  }

  private fun reader(): PageReader {
    val asset = { name: String -> File("src/main/assets/page-text/$name").readBytes() }
    return PageReader(asset("find.onnx"), asset("read.onnx"), asset("characters.txt"))
  }

  private fun resource(name: String) = javaClass.classLoader!!.getResource(name)!!.readBytes()

  /** Opens a JPEG with the computer's Java. By name, because Android's Java doesn't have it. */
  private fun picture(jpeg: ByteArray): Picture {
    val image =
      Class.forName("javax.imageio.ImageIO")
        .getMethod("read", java.io.InputStream::class.java)
        .invoke(null, jpeg.inputStream())
    val type = Class.forName("java.awt.image.BufferedImage")
    val int = Int::class.javaPrimitiveType
    val width = type.getMethod("getWidth").invoke(image) as Int
    val height = type.getMethod("getHeight").invoke(image) as Int
    val pixels =
      type
        .getMethod("getRGB", int, int, int, int, IntArray::class.java, int, int)
        .invoke(image, 0, 0, width, height, null, 0, width) as IntArray
    return Picture(pixels, width, height)
  }
}
