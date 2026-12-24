# page-field

The words of a page in your own copy (1.2, F27), edited in the phone's own text field: `UITextView` on iPhone (`ios/RCPageField.mm`), `EditText` on Android (`PageField.kt`). The app uses it through `src/ui/PageField.tsx`.

**Why not React Native's `TextInput`:** highlights there are coloured text sent back from JavaScript after every key, which can make the cursor jump and break the way Hindi is typed. It also has no way to add to the menu at the selection.

- **The phone owns the words.** `initialText` and `initialMarks` are read once. After that the field only tells what changed. To show another page, give the view another `key`.
- **A highlight is part of the text**, so it moves with its words. Words typed inside one join it; words typed at its ends don't. Spaces at either end of a selection are left out.
- **The menu** keeps the phone's own items and adds Highlight, Remove Highlight and the actions it is given. On iPhone that needs iOS 16; before it, only the phone's own items show.
- **Undo** takes back typing and highlights in the order they were made. iPhone uses the phone's own undo. Android's knows nothing of highlights, so `PageHistory.kt` keeps one.
- **Hindi** comes from a second font, which stands behind the first. Before Android 10 the phone's own Hindi font shows instead.
- Places in the text count UTF-16 units, as JavaScript does.

React Native makes the code between the two sides from `src/StoddlePageFieldNativeComponent.ts` (its codegen) when the app is built.
