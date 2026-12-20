// SPDX-License-Identifier: AGPL-3.0-or-later
// The iPhone's reader on a Mac, for comparing page photos: see the module's README.
#import "../ios/RCPageReader.h"

int main(int count, const char *paths[])
{
  @autoreleasepool {
    for (int i = 1; i < count; i++) {
      NSURL *file = [NSURL fileURLWithPath:@(paths[i])];
      NSDate *start = [NSDate date];
      NSError *error = nil;
      NSArray<NSDictionary *> *lines = RCReadPage(file, &error);
      printf("== %s: %lu lines, %.0f ms %s\n", paths[i], (unsigned long)lines.count,
             -start.timeIntervalSinceNow * 1000, error.localizedDescription.UTF8String ?: "");
      for (NSDictionary *line in lines)
        printf("%.3f %.3f %.3f %.3f %.2f %.3f %s\n", [line[@"x"] doubleValue], [line[@"y"] doubleValue],
               [line[@"width"] doubleValue], [line[@"height"] doubleValue],
               [line[@"confidence"] doubleValue], [line[@"lean"] doubleValue],
               [line[@"text"] UTF8String]);
    }
  }
  return 0;
}
