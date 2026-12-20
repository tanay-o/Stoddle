// SPDX-License-Identifier: AGPL-3.0-or-later
package com.dankat.stoddle.pagetext

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtLoggingLevel
import ai.onnxruntime.OrtSession
import java.nio.FloatBuffer
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/** A picture as rows of ARGB pixels. */
class Picture(val pixels: IntArray, val width: Int, val height: Int) {
  /** Turned a quarter to the right, `quarters` times. */
  fun turned(quarters: Int): Picture {
    if (quarters % 4 == 0) return this
    val turned = IntArray(pixels.size)
    for (y in 0 until height) for (x in 0 until width) {
      val at = when (quarters % 4) {
        1 -> x * height + height - 1 - y
        2 -> (height - 1 - y) * width + width - 1 - x
        else -> (width - 1 - x) * height + y
      }
      turned[at] = pixels[y * width + x]
    }
    return if (quarters % 2 == 0) Picture(turned, width, height)
    else Picture(turned, height, width)
  }
}

/**
 * One line of text, with its place as parts of the upright picture's width and height. `lean` is how
 * far it falls for each width of the picture it crosses, as a part of the height.
 */
data class ReadLine(
  val text: String,
  val x: Float,
  val y: Float,
  val width: Float,
  val height: Float,
  val confidence: Float,
  val lean: Float,
)

/**
 * A line's box: its middle, the way it leans, and its half length and half thickness. `bend` is how
 * far the line's own middle is below the box's at each place along it, as a cubic of that place
 * from -1 to 1: near the fold of a book, lines curve.
 */
internal class Box(
  val x: Float,
  val y: Float,
  val alongX: Float,
  val alongY: Float,
  val halfLength: Float,
  val halfThickness: Float,
  val bend: FloatArray = FloatArray(4),
) {
  fun bendAt(along: Float): Float {
    val t = (along / halfLength).coerceIn(-1f, 1f)
    return bend[0] + t * (bend[1] + t * (bend[2] + t * bend[3]))
  }
}

/**
 * Reads a page with two PaddleOCR models: one finds the lines, the other reads each, in Latin
 * letters and Devanagari alike. No Android in here, so the tests run it on a computer.
 */
class PageReader(finder: ByteArray, reader: ByteArray, characters: ByteArray) : AutoCloseable {
  private val runtime = OrtEnvironment.getEnvironment()
  private val options = OrtSession.SessionOptions().apply {
    // Half the cores: a phone's slow ones would hold the fast ones up.
    setIntraOpNumThreads((Runtime.getRuntime().availableProcessors() / 2).coerceIn(1, 4))
    // Its warnings are about the models' leftovers, not about reading.
    setSessionLogLevel(OrtLoggingLevel.ORT_LOGGING_LEVEL_ERROR)
  }
  private val find = runtime.createSession(finder, options)
  private val recognise = runtime.createSession(reader, options)
  /** The model's answers by number: nothing, its characters, then a space. */
  private val characters = listOf("") + characters.toString(Charsets.UTF_8).split('\n') + " "

  /** The page's lines. A page photographed sideways or upside down is turned first. */
  fun read(photo: Picture): List<ReadLine> {
    val asTaken = Found(photo, boxes(photo))
    val found =
      if (sideways(asTaken.boxes))
        listOf(1, 3).map { turn -> photo.turned(turn).let { Found(it, boxes(it)) } }
          .maxByOrNull(::sure)!!
      else if (asTaken.boxes.size >= ENOUGH && sure(asTaken) < UNSURE)
        photo.turned(2).let { Found(it, boxes(it)) }
          .takeIf { sure(it) > sure(asTaken) } ?: asTaken
      else asTaken
    return lines(found.page, found.boxes)
  }

  private class Found(val page: Picture, val boxes: List<Box>)

  /** How sure the model is of the longest few lines: low when they are upside down. */
  private fun sure(found: Found): Float {
    val longest = found.boxes.sortedByDescending { it.halfLength }.take(ENOUGH)
    if (longest.isEmpty()) return 0f
    return longest.map { text(strip(found.page, it)).second }.average().toFloat()
  }

  private fun lines(page: Picture, boxes: List<Box>): List<ReadLine> =
    boxes.mapNotNull { box ->
      val (text, confidence) = text(strip(page, box))
      if (text.isBlank()) return@mapNotNull null
      val across = abs(box.alongX) * box.halfLength + abs(box.alongY) * box.halfThickness
      val down = abs(box.alongY) * box.halfLength + abs(box.alongX) * box.halfThickness
      val left = (box.x - across).coerceIn(0f, page.width.toFloat())
      val top = (box.y - down).coerceIn(0f, page.height.toFloat())
      ReadLine(
        text,
        left / page.width,
        top / page.height,
        ((box.x + across).coerceAtMost(page.width.toFloat()) - left) / page.width,
        ((box.y + down).coerceAtMost(page.height.toFloat()) - top) / page.height,
        confidence,
        box.alongY / box.alongX * page.width / page.height,
      )
    }

  override fun close() {
    find.close()
    recognise.close()
    options.close()
  }

  /** Where the lines are, in the picture's own pixels. */
  private fun boxes(page: Picture): List<Box> {
    val scale = FIND_LONGEST / max(page.width, page.height).toFloat()
    val width = sides(page.width * scale)
    val height = sides(page.height * scale)
    val input = FloatArray(3 * width * height)
    val stepX = page.width.toFloat() / width
    val stepY = page.height.toFloat() / height
    for (y in 0 until height) for (x in 0 until width) {
      // The average of the pixels each small one stands for, so thin strokes stay.
      val fromX = (x * stepX).toInt()
      val toX = min(page.width, max(fromX + 1, ((x + 1) * stepX).toInt()))
      val fromY = (y * stepY).toInt()
      val toY = min(page.height, max(fromY + 1, ((y + 1) * stepY).toInt()))
      var red = 0
      var green = 0
      var blue = 0
      for (row in fromY until toY) for (column in fromX until toX) {
        val pixel = page.pixels[row * page.width + column]
        red += pixel shr 16 and 0xff
        green += pixel shr 8 and 0xff
        blue += pixel and 0xff
      }
      val count = 255f * (toX - fromX) * (toY - fromY)
      val at = y * width + x
      // Blue first, as the models were trained.
      input[at] = (blue / count - 0.485f) / 0.229f
      input[at + width * height] = (green / count - 0.456f) / 0.224f
      input[at + 2 * width * height] = (red / count - 0.406f) / 0.225f
    }
    val likely = run(find, input, height, width) { FloatArray(width * height).also(it::get) }
    return groups(likely, width, height).map { box ->
      // Back to the picture's pixels. Both ways scale almost alike, so the box keeps its shape.
      Box(
        box.x * stepX,
        box.y * stepY,
        box.alongX,
        box.alongY,
        box.halfLength * stepX,
        box.halfThickness * stepY,
        FloatArray(4) { box.bend[it] * stepY },
      )
    }
  }

  /** A line cut out level, `STRIP` pixels high, as the reading model takes it. */
  private fun strip(page: Picture, box: Box): FloatArray {
    val unit = 2 * box.halfThickness / STRIP
    val width = (2 * box.halfLength / unit).roundToInt().coerceIn(16, STRIP_LONGEST)
    val unitAlong = 2 * box.halfLength / width
    // A short line has grey after it, up to the shortest the model was trained on.
    val padded = max(width, STRIP_SHORTEST)
    val input = FloatArray(3 * STRIP * padded)
    val samples = ceil(unit).toInt().coerceIn(1, 4)
    for (y in 0 until STRIP) for (x in 0 until width) {
      var red = 0f
      var green = 0f
      var blue = 0f
      for (down in 0 until samples) for (across in 0 until samples) {
        val along = (x + (across + 0.5f) / samples) * unitAlong - box.halfLength
        val below =
          (y + (down + 0.5f) / samples) * unit - box.halfThickness + box.bendAt(along)
        val atX = (box.x + along * box.alongX - below * box.alongY - 0.5f)
          .coerceIn(0f, page.width - 1f)
        val atY = (box.y + along * box.alongY + below * box.alongX - 0.5f)
          .coerceIn(0f, page.height - 1f)
        val left = atX.toInt()
        val top = atY.toInt()
        val right = min(left + 1, page.width - 1)
        val bottom = min(top + 1, page.height - 1)
        val partX = atX - left
        val partY = atY - top
        val corners = intArrayOf(
          page.pixels[top * page.width + left],
          page.pixels[top * page.width + right],
          page.pixels[bottom * page.width + left],
          page.pixels[bottom * page.width + right],
        )
        val shares = floatArrayOf(
          (1 - partX) * (1 - partY), partX * (1 - partY), (1 - partX) * partY, partX * partY,
        )
        for (i in 0 until 4) {
          red += (corners[i] shr 16 and 0xff) * shares[i]
          green += (corners[i] shr 8 and 0xff) * shares[i]
          blue += (corners[i] and 0xff) * shares[i]
        }
      }
      val half = 127.5f * samples * samples
      val at = y * padded + x
      input[at] = blue / half - 1
      input[at + STRIP * padded] = green / half - 1
      input[at + 2 * STRIP * padded] = red / half - 1
    }
    return input
  }

  /** The strip's text and how sure the model is, on average. */
  private fun text(strip: FloatArray): Pair<String, Float> =
    run(recognise, strip, STRIP, strip.size / 3 / STRIP) { answers ->
      val text = StringBuilder()
      var sure = 0f
      var count = 0
      var last = 0
      val chances = FloatArray(characters.size)
      while (answers.remaining() >= chances.size) {
        answers.get(chances)
        var best = 0
        for (i in chances.indices) if (chances[i] > chances[best]) best = i
        // The same answer twice running is one character; 0 is the gap between two.
        if (best != last && best != 0) {
          text.append(characters[best])
          sure += chances[best]
          count++
        }
        last = best
      }
      Pair(text.toString().trim(), if (count == 0) 0f else sure / count)
    }

  private fun <T> run(
    model: OrtSession,
    input: FloatArray,
    height: Int,
    width: Int,
    take: (FloatBuffer) -> T,
  ): T {
    val shape = longArrayOf(1, 3, height.toLong(), width.toLong())
    return OnnxTensor.createTensor(runtime, FloatBuffer.wrap(input), shape).use { tensor ->
      model.run(mapOf(model.inputNames.first() to tensor)).use { result ->
        take((result[0] as OnnxTensor).floatBuffer)
      }
    }
  }

  internal companion object {
    /** The long side of the picture the lines are looked for in. */
    const val FIND_LONGEST = 1280f
    const val STRIP = 48
    const val STRIP_SHORTEST = 320
    const val STRIP_LONGEST = 3200

    /** From the finder's own settings (`inference.yml`). */
    private const val LIKELY = 0.3f
    private const val SURE = 0.6f
    private const val GROW = 1.5f
    private const val SMALLEST = 12
    /** A line this many times as long as it is thick can bend; shorter ones are kept straight. */
    private const val BENDS_FROM = 5

    /** Lines enough to tell which way up a page is. */
    private const val ENOUGH = 5
    /** Less sure than this of its longest lines, and the page may be upside down. */
    private const val UNSURE = 0.9f

    /** Whether most lines run up or down the picture. */
    fun sideways(boxes: List<Box>): Boolean {
      val upright = boxes.count { it.halfThickness > 2 * it.halfLength }
      return upright >= ENOUGH && upright > boxes.size / 2
    }

    /** The finder takes sides in steps of 32. */
    private fun sides(length: Float) = max(32, (length / 32).roundToInt() * 32)

    /** The lines in the finder's answer: each group of touching likely pixels, as a box. */
    fun groups(likely: FloatArray, width: Int, height: Int): List<Box> {
      val seen = BooleanArray(likely.size)
      val queue = IntArray(likely.size)
      val boxes = mutableListOf<Box>()
      for (start in likely.indices) {
        if (seen[start] || likely[start] <= LIKELY) continue
        var size = 0
        queue[size++] = start
        seen[start] = true
        var next = 0
        var total = 0.0
        while (next < size) {
          val at = queue[next++]
          total += likely[at]
          val x = at % width
          val y = at / width
          for (row in max(0, y - 1)..min(height - 1, y + 1))
            for (column in max(0, x - 1)..min(width - 1, x + 1)) {
              val near = row * width + column
              if (!seen[near] && likely[near] > LIKELY) {
                seen[near] = true
                queue[size++] = near
              }
            }
        }
        if (size >= SMALLEST && total / size >= SURE) boxes += boxRound(queue, size, width)
      }
      return boxes
    }

    /** A box round the first `size` pixels, leaning as they do, and grown to the letters' edges. */
    private fun boxRound(pixels: IntArray, size: Int, width: Int): Box {
      var sumX = 0.0
      var sumY = 0.0
      for (i in 0 until size) {
        sumX += pixels[i] % width
        sumY += pixels[i] / width
      }
      val middleX = sumX / size
      val middleY = sumY / size
      var xx = 0.0
      var xy = 0.0
      var yy = 0.0
      for (i in 0 until size) {
        val x = pixels[i] % width - middleX
        val y = pixels[i] / width - middleY
        xx += x * x
        xy += x * y
        yy += y * y
      }
      var lean = atan2(2 * xy, xx - yy) / 2
      // Text runs across the page. Steeper than this is a short mark, such as a lone digit.
      if (abs(lean) > Math.PI / 4) lean = 0.0
      val alongX = cos(lean)
      val alongY = sin(lean)
      var left = Double.MAX_VALUE
      var right = -Double.MAX_VALUE
      var top = Double.MAX_VALUE
      var bottom = -Double.MAX_VALUE
      for (i in 0 until size) {
        val x = pixels[i] % width - middleX
        val y = pixels[i] / width - middleY
        val along = x * alongX + y * alongY
        val below = y * alongX - x * alongY
        left = min(left, along)
        right = max(right, along)
        top = min(top, below)
        bottom = max(bottom, below)
      }
      val length = right - left + 1
      val along = (left + right) / 2
      val below = (top + bottom) / 2
      // The line's middle and thickness in each small step along it.
      val steps = ceil(length).toInt().coerceAtLeast(1)
      val highest = DoubleArray(steps) { Double.MAX_VALUE }
      val lowest = DoubleArray(steps) { -Double.MAX_VALUE }
      for (i in 0 until size) {
        val x = pixels[i] % width - middleX
        val y = pixels[i] / width - middleY
        val at = (x * alongX + y * alongY - left).toInt().coerceIn(0, steps - 1)
        val down = y * alongX - x * alongY
        highest[at] = min(highest[at], down)
        lowest[at] = max(lowest[at], down)
      }
      val used = (0 until steps).filter { highest[it] <= lowest[it] }
      val thickness = used.map { lowest[it] - highest[it] + 1 }.sorted()[used.size / 2]
      val grow = length * thickness * GROW / (2 * (length + thickness))
      val half = length / 2 + grow
      val bend =
        if (length < BENDS_FROM * thickness) DoubleArray(4)
        else cubic(
          used.map { (it + 0.5 - length / 2) / half },
          used.map { (highest[it] + lowest[it]) / 2 - below },
        )
      val tall = if (length < BENDS_FROM * thickness) bottom - top + 1 else thickness
      return Box(
        (middleX + along * alongX - below * alongY + 0.5).toFloat(),
        (middleY + along * alongY + below * alongX + 0.5).toFloat(),
        alongX.toFloat(),
        alongY.toFloat(),
        half.toFloat(),
        (tall / 2 + grow).toFloat(),
        FloatArray(4) { bend[it].toFloat() },
      )
    }

    /** The cubic nearest to the points, by least squares. */
    private fun cubic(x: List<Double>, y: List<Double>): DoubleArray {
      val m = Array(4) { DoubleArray(5) }
      for (i in x.indices) {
        val powers = DoubleArray(4)
        powers[0] = 1.0
        for (k in 1 until 4) powers[k] = powers[k - 1] * x[i]
        for (row in 0 until 4) {
          for (column in 0 until 4) m[row][column] += powers[row] * powers[column]
          m[row][4] += powers[row] * y[i]
        }
      }
      for (k in 0 until 4) {
        val best = (k until 4).maxByOrNull { abs(m[it][k]) }!!
        val swap = m[k]; m[k] = m[best]; m[best] = swap
        if (abs(m[k][k]) < 1e-9) return DoubleArray(4)
        for (row in 0 until 4) if (row != k) {
          val share = m[row][k] / m[k][k]
          for (column in k until 5) m[row][column] -= share * m[k][column]
        }
      }
      return DoubleArray(4) { m[it][4] / m[it][it] }
    }
  }
}
