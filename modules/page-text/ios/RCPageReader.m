// SPDX-License-Identifier: AGPL-3.0-or-later
#import "RCPageReader.h"
#import <ImageIO/ImageIO.h>
#import <Vision/Vision.h>

/// Which way up the photo was taken, from the file. Vision reads sideways text badly.
static CGImagePropertyOrientation orientationOf(NSURL *file)
{
  CGImageSourceRef source = CGImageSourceCreateWithURL((__bridge CFURLRef)file, NULL);
  if (source == NULL) return kCGImagePropertyOrientationUp;
  NSDictionary *properties =
      CFBridgingRelease(CGImageSourceCopyPropertiesAtIndex(source, 0, NULL));
  CFRelease(source);
  NSNumber *value = properties[(__bridge NSString *)kCGImagePropertyOrientation];
  return value ? (CGImagePropertyOrientation)value.unsignedIntValue
               : kCGImagePropertyOrientationUp;
}

/// `orientation` after one more quarter turn to the right.
static CGImagePropertyOrientation turned(CGImagePropertyOrientation orientation)
{
  switch (orientation) {
    case kCGImagePropertyOrientationUp: return kCGImagePropertyOrientationRight;
    case kCGImagePropertyOrientationRight: return kCGImagePropertyOrientationDown;
    case kCGImagePropertyOrientationDown: return kCGImagePropertyOrientationLeft;
    default: return kCGImagePropertyOrientationUp;
  }
}

static NSArray<VNRecognizedTextObservation *> *recognise(
    NSURL *file, CGImagePropertyOrientation orientation, NSArray<NSString *> *wanted, NSError **error)
{
  VNRecognizeTextRequest *request = [[VNRecognizeTextRequest alloc] init];
  request.recognitionLevel = VNRequestTextRecognitionLevelAccurate;
  request.usesLanguageCorrection = YES;
  // An iPhone too old for Hindi reads what it can.
  NSArray<NSString *> *known = [request supportedRecognitionLanguagesAndReturnError:nil];
  NSMutableArray<NSString *> *languages = [NSMutableArray array];
  for (NSString *language in wanted)
    if ([known containsObject:language]) [languages addObject:language];
  if (languages.count > 0) request.recognitionLanguages = languages;
  VNImageRequestHandler *handler =
      [[VNImageRequestHandler alloc] initWithURL:file orientation:orientation options:@{}];
  return [handler performRequests:@[ request ] error:error] ? request.results : nil;
}

/// How many quarter turns to the right put most of the lines upright: Vision reads text that runs
/// up, down or backwards too, but its lines are then out of order.
static int quartersToTurn(NSArray<VNRecognizedTextObservation *> *lines)
{
  int runs[4] = {0, 0, 0, 0};
  for (VNRecognizedTextObservation *line in lines) {
    if ([line topCandidates:1].firstObject.string.length < 4) continue;
    // From the bottom left, so up is more.
    CGFloat right = line.topRight.x - line.topLeft.x;
    CGFloat up = line.topRight.y - line.topLeft.y;
    if (fabs(right) >= fabs(up)) runs[right >= 0 ? 0 : 2]++;
    else runs[up > 0 ? 1 : 3]++;
  }
  int total = runs[0] + runs[1] + runs[2] + runs[3];
  for (int i = 1; i < 4; i++)
    if (runs[i] >= 5 && runs[i] > total / 2) return i;
  return 0;
}

static BOOL hasDevanagari(NSArray<VNRecognizedTextObservation *> *lines)
{
  NSCharacterSet *letters = [NSCharacterSet characterSetWithRange:NSMakeRange(0x0900, 0x80)];
  for (VNRecognizedTextObservation *line in lines)
    if ([[line topCandidates:1].firstObject.string rangeOfCharacterFromSet:letters].location !=
        NSNotFound)
      return YES;
  return NO;
}

/// The gaps between a line's words: where the next word starts in the text, and the gap's place.
/// Vision can read two pages' lines as one, and they are parted at one of these.
static NSArray<NSDictionary *> *breaksIn(VNRecognizedText *text)
{
  NSMutableArray<NSDictionary *> *breaks = [NSMutableArray array];
  CGFloat end = -1;
  NSUInteger from = 0;
  for (NSString *word in [text.string componentsSeparatedByString:@" "]) {
    if (word.length > 0) {
      VNRectangleObservation *box = [text boundingBoxForRange:NSMakeRange(from, word.length)
                                                        error:nil];
      if (box != nil) {
        if (end >= 0)
          [breaks addObject:@{
            @"at" : @(from),
            @"x" : @((end + CGRectGetMinX(box.boundingBox)) / 2),
          }];
        end = CGRectGetMaxX(box.boundingBox);
      }
    }
    from += word.length + 1;
  }
  return breaks;
}

NSArray<NSDictionary *> *RCReadPage(NSURL *file, NSError **error)
{
  CGImagePropertyOrientation orientation = orientationOf(file);
  // Hindi first: with English first, or the language left to Vision, Devanagari was misread.
  NSArray<NSString *> *languages = @[ @"hi-IN", @"en-US" ];
  NSArray<VNRecognizedTextObservation *> *found = recognise(file, orientation, languages, error);
  if (found == nil) return nil;
  int quarters = quartersToTurn(found);
  for (int i = 0; i < quarters; i++) orientation = turned(orientation);
  // English reads better alone, so a page with no Devanagari on it is read again.
  BOOL english = found.count > 0 && !hasDevanagari(found);
  if (english || quarters > 0)
    found = recognise(file, orientation, english ? @[ @"en-US" ] : languages, nil) ?: found;

  NSMutableArray<NSDictionary *> *lines = [NSMutableArray array];
  for (VNRecognizedTextObservation *line in found) {
    VNRecognizedText *best = [line topCandidates:1].firstObject;
    if (best == nil) continue;
    CGRect box = line.boundingBox; // From the bottom left.
    CGFloat across = line.bottomRight.x - line.bottomLeft.x;
    CGFloat down = line.bottomLeft.y - line.bottomRight.y;
    [lines addObject:@{
      @"text" : best.string,
      @"x" : @(CGRectGetMinX(box)),
      @"y" : @(1 - CGRectGetMaxY(box)),
      @"width" : @(CGRectGetWidth(box)),
      @"height" : @(CGRectGetHeight(box)),
      @"confidence" : @(best.confidence),
      @"lean" : @(across > 0.001 ? down / across : 0),
      @"breaks" : breaksIn(best),
    }];
  }
  return lines;
}
