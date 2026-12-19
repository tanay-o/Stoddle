// SPDX-License-Identifier: AGPL-3.0-or-later
// Reads a photographed page (1.1). The photo lives in this module's own folder in the app's caches,
// which backups leave out, and is deleted as soon as it is read. Nothing is sent.
#import "RCPageReader.h"
#import <React/RCTBridgeModule.h>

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
