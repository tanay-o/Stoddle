// SPDX-License-Identifier: AGPL-3.0-or-later
#import "RCPageField.h"

#import <React/RCTConversions.h>
#import <react/renderer/components/StoddlePageFieldSpec/ComponentDescriptors.h>
#import <react/renderer/components/StoddlePageFieldSpec/EventEmitters.h>
#import <react/renderer/components/StoddlePageFieldSpec/Props.h>
#import <react/renderer/components/StoddlePageFieldSpec/RCTComponentViewHelpers.h>

using namespace facebook::react;

/** The name of a highlight's colour, kept in the text itself so it moves with its words. */
static NSAttributedStringKey const RCMarkName = @"StoddleMark";
static const CGFloat RCMarkAlpha = 0.75;

static UIColor *RCColour(const std::string &hex)
{
  unsigned value = 0;
  if (hex.size() == 7) {
    value = (unsigned)strtoul(hex.c_str() + 1, nullptr, 16);
  }
  return [UIColor colorWithRed:((value >> 16) & 255) / 255.0
                         green:((value >> 8) & 255) / 255.0
                          blue:(value & 255) / 255.0
                         alpha:1];
}

static NSArray<NSString *> *RCStrings(const std::vector<std::string> &values)
{
  NSMutableArray *strings = [NSMutableArray arrayWithCapacity:values.size()];
  for (const auto &value : values) {
    [strings addObject:RCTNSStringFromString(value)];
  }
  return strings;
}

@interface RCPageField () <UITextViewDelegate, RCTStoddlePageFieldViewProtocol>
@end

@implementation RCPageField {
  UITextView *_field;
  NSDictionary<NSAttributedStringKey, id> *_plain;
  NSArray<NSString *> *_colourNames;
  NSArray<NSString *> *_colourTitles;
  NSArray<UIColor *> *_colours;
  NSArray<NSString *> *_actionIds;
  NSArray<NSString *> *_actionTitles;
  BOOL _filled;
}

+ (ComponentDescriptorProvider)componentDescriptorProvider
{
  return concreteComponentDescriptorProvider<StoddlePageFieldComponentDescriptor>();
}

/** The words and the undo history belong to one page, so a view is never used for another. */
+ (BOOL)shouldBeRecycled
{
  return NO;
}

- (instancetype)initWithFrame:(CGRect)frame
{
  if (self = [super initWithFrame:frame]) {
    static const auto defaultProps = std::make_shared<const StoddlePageFieldProps>();
    _props = defaultProps;
    _field = [[UITextView alloc] initWithFrame:self.bounds];
    _field.backgroundColor = UIColor.clearColor;
    _field.textContainerInset = UIEdgeInsetsZero;
    _field.textContainer.lineFragmentPadding = 0;
    _field.showsVerticalScrollIndicator = NO;
    _field.alwaysBounceVertical = NO;
    // Pasted words take the page's own look.
    _field.allowsEditingTextAttributes = NO;
    _field.delegate = self;
    self.contentView = _field;
    NSNotificationCenter *center = NSNotificationCenter.defaultCenter;
    for (NSNotificationName name in @[
           NSUndoManagerDidUndoChangeNotification,
           NSUndoManagerDidRedoChangeNotification,
           NSUndoManagerDidCloseUndoGroupNotification
         ]) {
      [center addObserver:self selector:@selector(undoChanged:) name:name object:nil];
    }
  }
  return self;
}

- (void)dealloc
{
  [NSNotificationCenter.defaultCenter removeObserver:self];
}

- (void)updateProps:(const Props::Shared &)props oldProps:(const Props::Shared &)oldProps
{
  const auto &next = *std::static_pointer_cast<const StoddlePageFieldProps>(props);
  const auto &before = *std::static_pointer_cast<const StoddlePageFieldProps>(_props);

  _colourNames = RCStrings(next.colourNames);
  _colourTitles = RCStrings(next.colourTitles);
  _actionIds = RCStrings(next.actionIds);
  _actionTitles = RCStrings(next.actionTitles);
  NSMutableArray *colours = [NSMutableArray new];
  for (const auto &value : next.colourValues) {
    [colours addObject:RCColour(value)];
  }
  _colours = colours;
  _field.accessibilityLabel = RCTNSStringFromString(next.label);
  _field.tintColor = RCColour(next.caret);

  if (!_filled || next.fontFamily != before.fontFamily || next.hindiFamily != before.hindiFamily ||
      next.fontSize != before.fontSize || next.lineHeight != before.lineHeight || next.ink != before.ink) {
    [self dressIn:next];
  }
  if (!_filled) {
    _filled = YES;
    _field.attributedText = [[NSAttributedString alloc] initWithString:RCTNSStringFromString(next.initialText)
                                                            attributes:_plain];
    [self paintMarks:RCTNSStringFromString(next.initialMarks)];
    _field.typingAttributes = _plain;
  }
  [super updateProps:props oldProps:oldProps];
}

/** The page's font, with another behind it for Hindi, on lines of one height. */
- (void)dressIn:(const StoddlePageFieldProps &)props
{
  UIFontDescriptor *hindi =
      [UIFontDescriptor fontDescriptorWithName:RCTNSStringFromString(props.hindiFamily) size:props.fontSize];
  UIFontDescriptor *look = [[UIFontDescriptor fontDescriptorWithName:RCTNSStringFromString(props.fontFamily)
                                                                size:props.fontSize]
      fontDescriptorByAddingAttributes:@{UIFontDescriptorCascadeListAttribute : @[ hindi ]}];
  UIFont *font = [UIFont fontWithDescriptor:look size:props.fontSize];
  NSMutableParagraphStyle *lines = [NSMutableParagraphStyle new];
  lines.minimumLineHeight = props.lineHeight;
  lines.maximumLineHeight = props.lineHeight;
  _plain = @{
    NSFontAttributeName : font,
    NSForegroundColorAttributeName : RCColour(props.ink),
    NSParagraphStyleAttributeName : lines,
    NSBaselineOffsetAttributeName : @((props.lineHeight - font.lineHeight) / 2),
  };
  if (_field.textStorage.length > 0) {
    [_field.textStorage addAttributes:_plain range:NSMakeRange(0, _field.textStorage.length)];
  }
}

#pragma mark - VoiceOver

/** The text field itself is what VoiceOver reads and edits. Counted too, this view would cover it. */
- (NSObject *)accessibilityElement
{
  return _field;
}

- (BOOL)isAccessibilityElement
{
  return NO;
}

#pragma mark - Highlights

- (UIColor *)colourNamed:(NSString *)name
{
  NSUInteger at = name ? [_colourNames indexOfObject:name] : NSNotFound;
  return at < _colours.count ? [_colours[at] colorWithAlphaComponent:RCMarkAlpha] : nil;
}

- (void)paint:(NSString *)name range:(NSRange)range
{
  UIColor *colour = [self colourNamed:name];
  if (colour) {
    [_field.textStorage addAttributes:@{RCMarkName : name, NSBackgroundColorAttributeName : colour} range:range];
  } else {
    [_field.textStorage removeAttribute:RCMarkName range:range];
    [_field.textStorage removeAttribute:NSBackgroundColorAttributeName range:range];
  }
}

- (void)paintMarks:(NSString *)json
{
  NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
  NSArray *marks = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
  if (![marks isKindOfClass:NSArray.class]) {
    return;
  }
  for (NSDictionary *mark in marks) {
    NSUInteger start = [mark[@"start"] unsignedIntegerValue];
    NSUInteger end = MIN([mark[@"end"] unsignedIntegerValue], _field.textStorage.length);
    if (start < end) {
      [self paint:mark[@"colour"] range:NSMakeRange(start, end - start)];
    }
  }
}

/** Every stretch of `range` with the colour it has now, to put back. */
- (NSArray<NSDictionary *> *)marksIn:(NSRange)range
{
  NSMutableArray *found = [NSMutableArray new];
  [_field.textStorage enumerateAttribute:RCMarkName
                                 inRange:range
                                 options:0
                              usingBlock:^(NSString *name, NSRange at, BOOL *stop) {
                                [found addObject:@{@"at" : [NSValue valueWithRange:at], @"name" : name ?: @""}];
                              }];
  return found;
}

/** Changes highlights as one step the phone's own undo knows, among the typing. */
- (void)repaint:(NSArray<NSDictionary *> *)stretches
{
  NSMutableArray *before = [NSMutableArray new];
  for (NSDictionary *stretch in stretches) {
    [before addObjectsFromArray:[self marksIn:[stretch[@"at"] rangeValue]]];
  }
  [[_field.undoManager prepareWithInvocationTarget:self] repaint:before];
  [_field.textStorage beginEditing];
  for (NSDictionary *stretch in stretches) {
    [self paint:stretch[@"name"] range:[stretch[@"at"] rangeValue]];
  }
  [_field.textStorage endEditing];
  [self tellChange];
}

- (void)mark:(NSString *)name range:(NSRange)range
{
  // Not the spaces at either end, which a selection often takes along.
  NSString *text = _field.text;
  NSCharacterSet *blank = NSCharacterSet.whitespaceAndNewlineCharacterSet;
  while (range.length > 0 && [blank characterIsMember:[text characterAtIndex:range.location]]) {
    range.location++;
    range.length--;
  }
  while (range.length > 0 && [blank characterIsMember:[text characterAtIndex:NSMaxRange(range) - 1]]) {
    range.length--;
  }
  if (range.length == 0) {
    return;
  }
  [self repaint:@[ @{@"at" : [NSValue valueWithRange:range], @"name" : name} ]];
  _field.selectedRange = NSMakeRange(NSMaxRange(range), 0);
}

#pragma mark - The menu at the words

- (UIMenu *)textView:(UITextView *)textView
    editMenuForTextInRange:(NSRange)range
          suggestedActions:(NSArray<UIMenuElement *> *)suggested API_AVAILABLE(ios(16.0))
{
  if (range.length == 0) {
    return nil;
  }
  const auto &props = *std::static_pointer_cast<const StoddlePageFieldProps>(_props);
  __weak RCPageField *weakSelf = self;
  NSMutableArray<UIMenuElement *> *pens = [NSMutableArray new];
  for (NSUInteger i = 0; i < _colourNames.count; i++) {
    NSString *name = _colourNames[i];
    UIImage *dot = [[UIImage systemImageNamed:@"circle.fill"] imageWithTintColor:_colours[i]
                                                                  renderingMode:UIImageRenderingModeAlwaysOriginal];
    [pens addObject:[UIAction actionWithTitle:_colourTitles[i]
                                        image:dot
                                   identifier:nil
                                      handler:^(UIAction *action) {
                                        [weakSelf mark:name range:range];
                                      }]];
  }
  UIMenuOptions options = 0;
  if (@available(iOS 17.0, *)) {
    options = UIMenuOptionsDisplayAsPalette;
  }
  NSMutableArray<UIMenuElement *> *ours = [NSMutableArray new];
  // A sticky note has no highlighter for its words.
  if (pens.count > 0) {
    [ours addObject:[UIMenu menuWithTitle:RCTNSStringFromString(props.highlightTitle)
                                    image:nil
                               identifier:nil
                                  options:options
                                 children:pens]];
  }
  BOOL marked = NO;
  for (NSDictionary *stretch in [self marksIn:range]) {
    marked = marked || [stretch[@"name"] length] > 0;
  }
  if (marked) {
    [ours addObject:[UIAction actionWithTitle:RCTNSStringFromString(props.removeTitle)
                                        image:nil
                                   identifier:nil
                                      handler:^(UIAction *action) {
                                        [weakSelf mark:@"" range:range];
                                      }]];
  }
  for (NSUInteger i = 0; i < _actionIds.count; i++) {
    NSString *identifier = _actionIds[i];
    [ours addObject:[UIAction actionWithTitle:_actionTitles[i]
                                        image:nil
                                   identifier:nil
                                      handler:^(UIAction *action) {
                                        [weakSelf tellAction:identifier range:range];
                                      }]];
  }

  // After Cut, Copy and Paste, before Look Up and the rest.
  NSMutableArray<UIMenuElement *> *all = [suggested mutableCopy];
  NSUInteger at = [suggested indexOfObjectPassingTest:^BOOL(UIMenuElement *item, NSUInteger index, BOOL *stop) {
    return [item isKindOfClass:UIMenu.class] && [((UIMenu *)item).identifier isEqualToString:UIMenuStandardEdit];
  }];
  [all insertObject:[UIMenu menuWithTitle:@"" image:nil identifier:nil options:UIMenuOptionsDisplayInline children:ours]
            atIndex:at == NSNotFound ? 0 : at + 1];
  return [UIMenu menuWithChildren:all];
}

#pragma mark - Typing

- (void)textViewDidChange:(UITextView *)textView
{
  [self tellChange];
}

/**
 * What is typed over `range` joins a highlight only inside it, not at its end. A corrected word keeps
 * the one it had.
 */
- (void)dressTypingIn:(NSRange)range
{
  // Half-written letters (Hindi, Chinese) are the keyboard's own until it is done with them.
  if (_field.markedTextRange) {
    return;
  }
  NSTextStorage *text = _field.textStorage;
  NSUInteger before = range.length > 0 ? range.location : range.location - 1;
  NSUInteger after = range.length > 0 ? NSMaxRange(range) - 1 : range.location;
  NSMutableDictionary *typing = [_plain mutableCopy];
  if ((range.length > 0 || range.location > 0) && after < text.length) {
    NSString *left = [text attribute:RCMarkName atIndex:before effectiveRange:nil];
    NSString *right = [text attribute:RCMarkName atIndex:after effectiveRange:nil];
    UIColor *colour = [left isEqualToString:right] ? [self colourNamed:left] : nil;
    if (colour) {
      typing[RCMarkName] = left;
      typing[NSBackgroundColorAttributeName] = colour;
    }
  }
  _field.typingAttributes = typing;
}

/** Here, right before the letters go in: the phone puts back its own choice after a cursor move. */
- (BOOL)textView:(UITextView *)textView
    shouldChangeTextInRange:(NSRange)range
            replacementText:(NSString *)text
{
  [self dressTypingIn:range];
  return YES;
}

- (void)textViewDidChangeSelection:(UITextView *)textView
{
  [self tellState];
}

- (void)textViewDidBeginEditing:(UITextView *)textView
{
  [self tellState];
}

- (void)textViewDidEndEditing:(UITextView *)textView
{
  [self tellState];
}

- (void)undoChanged:(NSNotification *)note
{
  if (note.object == _field.undoManager) {
    [self tellState];
  }
}

#pragma mark - Telling the app

- (std::shared_ptr<const StoddlePageFieldEventEmitter>)emitter
{
  return std::static_pointer_cast<const StoddlePageFieldEventEmitter>(_eventEmitter);
}

- (void)tellChange
{
  if (!_eventEmitter) {
    return;
  }
  NSMutableArray *marks = [NSMutableArray new];
  for (NSDictionary *stretch in [self marksIn:NSMakeRange(0, _field.textStorage.length)]) {
    if ([stretch[@"name"] length] > 0) {
      NSRange at = [stretch[@"at"] rangeValue];
      [marks addObject:@{@"start" : @(at.location), @"end" : @(NSMaxRange(at)), @"colour" : stretch[@"name"]}];
    }
  }
  NSData *json = [NSJSONSerialization dataWithJSONObject:marks options:0 error:nil];
  NSString *list = [[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding];
  [self emitter]->onFieldChange({.text = RCTStringFromNSString(_field.text), .marks = RCTStringFromNSString(list)});
  [self tellState];
}

- (void)tellState
{
  if (!_eventEmitter) {
    return;
  }
  NSRange at = _field.selectedRange;
  [self emitter]->onFieldState({
      .start = (int)at.location,
      .end = (int)NSMaxRange(at),
      .focused = (bool)_field.isFirstResponder,
      .canUndo = (bool)_field.undoManager.canUndo,
      .canRedo = (bool)_field.undoManager.canRedo,
  });
}

- (void)tellAction:(NSString *)identifier range:(NSRange)range
{
  if (!_eventEmitter || NSMaxRange(range) > _field.text.length) {
    return;
  }
  [self emitter]->onFieldAction({
      .id = RCTStringFromNSString(identifier),
      .text = RCTStringFromNSString([_field.text substringWithRange:range]),
      .start = (int)range.location,
      .end = (int)NSMaxRange(range),
  });
}

#pragma mark - What the app asks for

- (void)handleCommand:(const NSString *)commandName args:(const NSArray *)args
{
  RCTStoddlePageFieldHandleCommand(self, commandName, args);
}

- (void)focusField
{
  [_field becomeFirstResponder];
}

- (void)blurField
{
  [_field resignFirstResponder];
}

- (void)undo
{
  [_field.undoManager undo];
}

- (void)redo
{
  [_field.undoManager redo];
}

- (void)highlight:(NSString *)colour
{
  [self mark:colour range:_field.selectedRange];
}

@end
