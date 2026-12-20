// SPDX-License-Identifier: AGPL-3.0-or-later
// Reads a photographed page (1.1). The photo lives in this module's own folder in the app's caches,
// which backups leave out, and is deleted as soon as it is read. Nothing is sent.
#import "RCPageReader.h"
#import <React/RCTBridgeModule.h>
#import <UIKit/UIKit.h>

@interface RCPageText : NSObject <RCTBridgeModule>
@end

@implementation RCPageText

RCT_EXPORT_MODULE(RCPageText)

+ (BOOL)requiresMainQueueSetup { return NO; }

// One page at a time, off the main thread.
- (dispatch_queue_t)methodQueue
{
  return dispatch_queue_create("com.dankat.stoddle.page-text", DISPATCH_QUEUE_SERIAL);
}

static NSURL *photoFolder(void)
{
  NSURL *caches = [[NSFileManager defaultManager] URLsForDirectory:NSCachesDirectory
                                                         inDomains:NSUserDomainMask].firstObject;
  return [caches URLByAppendingPathComponent:@"page-scan" isDirectory:YES];
}

/// Vision loads its models on the first read after an install or an update, which can take half a
/// minute. Reading a made-up line as the camera opens has them ready by the time a photo is taken.
static void warmUp(void)
{
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
      UIImage *line = [[[UIGraphicsImageRenderer alloc] initWithSize:CGSizeMake(400, 80)]
          imageWithActions:^(UIGraphicsImageRendererContext *context) {
            [UIColor.whiteColor setFill];
            [context fillRect:CGRectMake(0, 0, 400, 80)];
            [@"A page to read" drawAtPoint:CGPointMake(20, 20)
                            withAttributes:@{NSFontAttributeName : [UIFont systemFontOfSize:30]}];
          }];
      NSURL *file = [NSURL fileURLWithPath:[NSTemporaryDirectory()
                                               stringByAppendingPathComponent:@"page-text.jpg"]];
      if ([UIImageJPEGRepresentation(line, 0.9) writeToURL:file atomically:YES])
        RCReadPage(file, nil);
      [[NSFileManager defaultManager] removeItemAtURL:file error:nil];
    });
  });
}

RCT_EXPORT_METHOD(prepare:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  NSFileManager *files = [NSFileManager defaultManager];
  NSURL *folder = photoFolder();
  [files removeItemAtURL:folder error:nil];
  NSError *error = nil;
  if (![files createDirectoryAtURL:folder
          withIntermediateDirectories:YES
                           attributes:nil
                                error:&error]) {
    reject(@"E_PAGE_FOLDER", error.localizedDescription, error);
    return;
  }
  NSString *name = [NSUUID.UUID.UUIDString stringByAppendingPathExtension:@"jpg"];
  resolve([folder URLByAppendingPathComponent:name isDirectory:NO].path);
  warmUp();
}

RCT_EXPORT_METHOD(read:(NSString *)path
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  // Only this folder's own photos: whatever is read here is deleted.
  NSURL *file = [photoFolder() URLByAppendingPathComponent:path.lastPathComponent isDirectory:NO];
  NSError *error = nil;
  NSArray<NSDictionary *> *lines = nil;
  @try {
    lines = RCReadPage(file, &error);
  } @finally {
    [[NSFileManager defaultManager] removeItemAtURL:file error:nil];
  }
  if (lines == nil) {
    reject(@"E_PAGE_READ", error.localizedDescription ?: @"The page couldn't be read.", error);
    return;
  }
  resolve(lines);
}

@end
