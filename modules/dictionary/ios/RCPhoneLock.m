// SPDX-License-Identifier: AGPL-3.0-or-later
// Notes whether the phone was locked after the app went to the background, so the reading timer
// can count that time. iOS tells an app about a lock only through data protection: about ten
// seconds after locking, on a phone with a passcode asked for at once. A short background task
// keeps the app awake long enough to hear it. Public APIs only; nothing leaves the phone.
#import <LocalAuthentication/LocalAuthentication.h>
#import <React/RCTBridgeModule.h>
#import <UIKit/UIKit.h>

static NSString *const kLocked = @"rc_phone_locked";
static const NSTimeInterval kWait = 25;

@interface RCPhoneLock : NSObject <RCTBridgeModule>
@end

@implementation RCPhoneLock {
  UIBackgroundTaskIdentifier _task;
}

RCT_EXPORT_MODULE(RCPhoneLock)

+ (BOOL)requiresMainQueueSetup { return YES; }
- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }

- (instancetype)init
{
  if ((self = [super init])) {
    _task = UIBackgroundTaskInvalid;
    NSNotificationCenter *centre = [NSNotificationCenter defaultCenter];
    [centre addObserver:self selector:@selector(leftApp)
                   name:UIApplicationDidEnterBackgroundNotification object:nil];
    [centre addObserver:self selector:@selector(endWait)
                   name:UIApplicationWillEnterForegroundNotification object:nil];
    [centre addObserver:self selector:@selector(phoneLocked)
                   name:UIApplicationProtectedDataWillBecomeUnavailable object:nil];
  }
  return self;
}

- (void)dealloc
{
  [[NSNotificationCenter defaultCenter] removeObserver:self];
}

- (void)leftApp
{
  UIApplication *app = UIApplication.sharedApplication;
  [[NSUserDefaults standardUserDefaults] setBool:!app.protectedDataAvailable forKey:kLocked];
  [self endWait];
  __weak RCPhoneLock *weakSelf = self;
  _task = [app beginBackgroundTaskWithName:@"rc-phone-lock" expirationHandler:^{
    [weakSelf endWait];
  }];
  UIBackgroundTaskIdentifier started = _task;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(kWait * NSEC_PER_SEC)),
                 dispatch_get_main_queue(), ^{
    RCPhoneLock *strongSelf = weakSelf;
    if (strongSelf && strongSelf->_task == started) [strongSelf endWait];
  });
}

- (void)phoneLocked
{
  // Only a lock heard while waiting, or as the app leaves, counts.
  UIApplicationState state = UIApplication.sharedApplication.applicationState;
  if (state != UIApplicationStateActive && _task != UIBackgroundTaskInvalid) {
    [[NSUserDefaults standardUserDefaults] setBool:YES forKey:kLocked];
    [self endWait];
  }
}

- (void)endWait
{
  if (_task == UIBackgroundTaskInvalid) return;
  UIBackgroundTaskIdentifier task = _task;
  _task = UIBackgroundTaskInvalid;
  [UIApplication.sharedApplication endBackgroundTask:task];
}

RCT_EXPORT_METHOD(lockedSinceLeaving:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  resolve(@([[NSUserDefaults standardUserDefaults] boolForKey:kLocked]));
}

RCT_EXPORT_METHOD(canTellLock:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
  LAContext *context = [LAContext new];
  resolve(@([context canEvaluatePolicy:LAPolicyDeviceOwnerAuthentication error:nil]));
}

@end
