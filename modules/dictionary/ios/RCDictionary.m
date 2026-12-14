// SPDX-License-Identifier: AGPL-3.0-or-later
// The phone's own dictionary (works offline) and an in-app Safari page. Nothing here goes online
// by itself: Safari does, only when the reader asks to search the web.
#import <React/RCTBridgeModule.h>
#import <React/RCTUtils.h>
#import <SafariServices/SafariServices.h>
#import <UIKit/UIKit.h>

@interface RCDictionary : NSObject <RCTBridgeModule>
@end

@implementation RCDictionary

RCT_EXPORT_MODULE(RCDictionary)

+ (BOOL)requiresMainQueueSetup { return NO; }
- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }

RCT_EXPORT_METHOD(hasDefinition:(NSString *)term
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  resolve(@([UIReferenceLibraryViewController dictionaryHasDefinitionForTerm:term]));
}

RCT_EXPORT_METHOD(define:(NSString *)term
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  UIViewController *top = RCTPresentedViewController();
  if (!top) { resolve(@NO); return; }
  UIReferenceLibraryViewController *vc = [[UIReferenceLibraryViewController alloc] initWithTerm:term];
  [top presentViewController:vc animated:YES completion:nil];
  resolve(@YES);
}

RCT_EXPORT_METHOD(openWeb:(NSString *)url
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  NSURL *u = [NSURL URLWithString:url];
  UIViewController *top = RCTPresentedViewController();
  if (!u || !top) { resolve(@NO); return; }
  SFSafariViewController *vc = [[SFSafariViewController alloc] initWithURL:u];
  [top presentViewController:vc animated:YES completion:nil];
  resolve(@YES);
}

@end
