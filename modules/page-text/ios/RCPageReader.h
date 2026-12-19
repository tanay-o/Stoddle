// SPDX-License-Identifier: AGPL-3.0-or-later
#import <Foundation/Foundation.h>

/// The lines Apple's Vision reads in the photo at `file`, on this device, each with its text,
/// confidence and place (`x`, `y`, `width`, `height`, as parts of the upright photo, from its top
/// left). Nil with an error when the photo can't be read. No React here, so it also runs on a Mac.
NSArray<NSDictionary *> *RCReadPage(NSURL *file, NSError **error);
