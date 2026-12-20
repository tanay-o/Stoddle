// SPDX-License-Identifier: AGPL-3.0-or-later
#import <Foundation/Foundation.h>

/// The lines Apple's Vision reads in the photo at `file`, on this device, each with its text,
/// confidence and place (`x`, `y`, `width`, `height`, as parts of the upright photo, from its top
/// left), how far it falls for each width of the photo (`lean`), and the gaps between its words
/// (`breaks`). A page photographed sideways is turned first. Nil with an error when the photo can't be read. No React here, so it also runs on a Mac.
NSArray<NSDictionary *> *RCReadPage(NSURL *file, NSError **error);
