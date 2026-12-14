// SPDX-License-Identifier: AGPL-3.0-or-later
// Writes an export (0.16.0) to a file in the app's caches, which backups leave out, so the
// system's Save dialog can copy it where the reader picks; then removes it. Nothing is sent.
#import <React/RCTBridgeModule.h>

@interface RCExportFile : NSObject <RCTBridgeModule>
@end

@implementation RCExportFile

RCT_EXPORT_MODULE(RCExportFile)

+ (BOOL)requiresMainQueueSetup { return NO; }

static NSURL *exportFolder(void)
{
  NSURL *caches = [[NSFileManager defaultManager] URLsForDirectory:NSCachesDirectory
                                                         inDomains:NSUserDomainMask].firstObject;
  return [caches URLByAppendingPathComponent:@"export" isDirectory:YES];
}

RCT_EXPORT_METHOD(writeCacheFile:(NSString *)name
                  text:(NSString *)text
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  NSString *safe = [[name stringByReplacingOccurrencesOfString:@"/" withString:@"-"]
                    stringByReplacingOccurrencesOfString:@":" withString:@"-"];
  NSURL *folder = exportFolder();
  NSError *error = nil;
  [[NSFileManager defaultManager] createDirectoryAtURL:folder
                           withIntermediateDirectories:YES
                                            attributes:nil
                                                 error:&error];
  NSURL *file = [folder URLByAppendingPathComponent:safe isDirectory:NO];
  if (error == nil)
    [text writeToURL:file atomically:YES encoding:NSUTF8StringEncoding error:&error];
  if (error != nil) {
    reject(@"E_EXPORT_WRITE", error.localizedDescription, error);
    return;
  }
  resolve(file.absoluteString);
}

RCT_EXPORT_METHOD(clearCacheFiles:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  [[NSFileManager defaultManager] removeItemAtURL:exportFolder() error:nil];
  resolve(nil);
}

@end
