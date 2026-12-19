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

NSArray<NSDictionary *> *RCReadPage(NSURL *file, NSError **error)
{
  VNRecognizeTextRequest *request = [[VNRecognizeTextRequest alloc] init];
  request.recognitionLevel = VNRequestTextRecognitionLevelAccurate;
  request.usesLanguageCorrection = YES;
  // Hindi first: with English first, or the language left to Vision, Devanagari page numbers were
  // misread. English reads well this way too. An iPhone too old for Hindi reads what it can.
  NSArray<NSString *> *known = [request supportedRecognitionLanguagesAndReturnError:nil];
  NSMutableArray<NSString *> *languages = [NSMutableArray array];
  for (NSString *language in @[ @"hi-IN", @"en-US" ])
    if ([known containsObject:language]) [languages addObject:language];
  if (languages.count > 0) request.recognitionLanguages = languages;

  VNImageRequestHandler *handler =
      [[VNImageRequestHandler alloc] initWithURL:file orientation:orientationOf(file) options:@{}];
  if (![handler performRequests:@[ request ] error:error]) return nil;

  NSMutableArray<NSDictionary *> *lines = [NSMutableArray array];
  for (VNRecognizedTextObservation *found in request.results) {
    VNRecognizedText *best = [found topCandidates:1].firstObject;
    if (best == nil) continue;
    CGRect box = found.boundingBox; // From the bottom left.
    [lines addObject:@{
      @"text" : best.string,
      @"x" : @(CGRectGetMinX(box)),
      @"y" : @(1 - CGRectGetMaxY(box)),
      @"width" : @(CGRectGetWidth(box)),
      @"height" : @(CGRectGetHeight(box)),
      @"confidence" : @(best.confidence),
    }];
  }
  return lines;
}
