# Changelog

Every version given to testers or a store is listed here, newest first. The rules for versions, build numbers and tags are in `docs/RELEASING.md`. Each section's text becomes the TestFlight "What to test" note and the Play release notes.

## [Unreleased]

### Added
- **Every book at its own size** (user's request): covers are shown whole, in the book's own shape, and small and large books look smaller and larger on your shelves, on their page and in Log reading. A picture book is no longer cut at the sides. The size comes from the library that knows the book; without one, its cover gives the shape. A circle's books are as large on every member's phone, and so is a book you lend.
- **Suggest a book to your circle** (user's request): members can suggest what to read next, from their shelf or typed in, with dates. Admins add it, change it first or decline it, on the circle's page or in Notifications. If you own the book, it turns in 3D as you suggest it, and your photos of it go along.
- **Share your photos of a circle's book** (user's request): when you add a book you photographed to your circle, Stoddle asks whether its members may have the spine and back too. The photos then come to them by themselves, and your copy turns in 3D.
- **A back cover that looks real** (user's request): a 3D book whose back you haven't photographed shows its genre, description, publisher and barcode. Your own photo takes its place.
- **More libraries to ask** (user's request): when Open Library doesn't know a book, Stoddle asks Inventaire and the national libraries of Germany and France, as your Internet setting allows. Covers can come from Inventaire. Search has Look in other libraries.
- **More about your books** (user's request): the series and its number, your own edition with its publisher, year and language, the format and size, and for a translation who translated it and its original title. Only what is known shows.
- **The 3D book has its real shape** (user's request) when its printed size is known, and a sharper front.
- **Scan the front cover when a barcode isn't known** (user's request): Stoddle reads the title and author from it on your phone, you check them, and the photo becomes the book's cover. It works offline. Or type the book in, as before.
- **Books with no author** (user's request): magazines, journals and guidebooks can be added without one. Stoddle fills in who published it when Open Library knows, or you can type it.
- **20 Bloom for photographing a book** (user's request): photograph the front, spine and back of a book you own, and the last photo pays, once a book. Books you photographed before are paid too.

### Fixed
- **Someone who joins your circle gets everything**, also from a member who has shared a great many quotes.
- **More little-known books are found** (user's request): a book the first search misses is asked for in other ways before Stoddle gives up.
- **Hindi and Marathi titles find their books**, in Search, Paste a list and Find online, also when Open Library has them only in Latin letters.
- **Hindi, Marathi, Gujarati, Tamil, Telugu and Kannada books show in their own script** (user's request) when you scan or search for them: गोदान, not Godāna. The author too, when Open Library has the exact spelling. Books already on your shelf stay as they are.
- **A translated book shows the title you asked for**, with its own cover: *The Book of Disquiet*, not *Livro do Desassossego*.
- **A book no longer gets another book's details** when Open Library's first answer has a different title.

## [1.2.0]: 2026-12-28 (build 39, beta 1)

### Added
- **100 Bloom, on us** (user's request): everyone gets it once, new to Stoddle or not.
- **The friends bar shows what each friend waits for** (user's request): the ring round a face on Messages has a colour for a book, a message and a request. Tap it to answer everything from that person on one page, with the buttons or a swipe: right accepts, left declines. A green dot means nearby. Someone who isn't a friend yet joins the bar while they wait for an answer.
- **Adding a book asks which way** (user's request): the plus offers **Type it in**, which opens Search, or **Scan it**. A scanned book gets its own page: photograph its front, spine and back, or skip that, then pick its shelf. **Scan another** goes straight on to the next book, with the same shelf ticked.
- **Pick a shelf in one tap** (user's request): the menu with each shelf's symbol now opens from Search and after a scan too, and a tap on a shelf adds the book.
- **Making a page, step by step** (user's request): write, draw, add stickers, see the whole page, then say where it goes. Every page is made this way, a photo or a scanned one too, and any step can be skipped or gone back to.
- **A page goes where you say** (user's request): at the front, on a page or at the back. Scroll to the page's number or tap it to type. A dedication at the front needs no number.
- **Write on sticky notes** (user's request): tap a note, then **Write**. It fills the screen to be typed and drawn on, and its words shrink to fit.
- **Things fly onto the page** (user's request): while you pick notes, tabs and strips from their packages, your page waits in the corner. It comes back up as the one you picked flies on, and you drag it where you like.
- **A mark on books with a photo missing** (user's request): a book you own shows a small camera until its front, spine and back are all photographed. Tap it to see what is missing and add it.
- **Swipe from the edge of the screen** (user's request): on iPhone, swipe in from the right edge for the next tab and from the left edge for the one before, in your dial's order. The dial's button changes colour as you go. On a page you opened, a swipe in from the left edge goes back, and Log reading keeps your session. On Android, changing tabs this way comes later.
- **Paste a list finds books as you type** (user's request): type a title, go to the next line, and tick or cross what was found. A cross shows the next match, and typing the author is the last resort. Pasting a whole list still works, and the line you type on stays over the keyboard.
- **Your picture in setup, step by step** (user's request): choose text or an emoji, then which, then drag a colour round it.
- **Your own letters** (user's request): up to three, in any script, in place of your initials. In setup, and with the plus under Picture and in Edit profile. Friends and circles on an older version see your initials.
- **Setup asks about you again** (user's request): your theme, how and how much you read, your languages, what you like beyond books, and which of these others see.
- **A new setup** (user's request): one short question a page. Bring your books first, from Goodreads, StoryGraph, another phone, a file or a pasted list. Scan the book you're reading, see it in 3D and photograph it if you like. Then Stoddle waits for the covers your Shelf shows and opens onto it. If you already use Stoddle you are asked once whether to take it: keep your profile, make another, or start over with a saved copy. It is always in Settings → Help.
- **Stoddle picks are 3D books with a line inside** (user's request): each opens to a page with a line from it, word for word, and tabs, strips and sticky notes all round. On its back it says who it is for. They come from the genres you like, 14 to 27 of them, and are offered in setup and at the top of an empty Shelf. You choose whether they get a shelf of their own or go across your shelves, and you wait with their covers drifting by until they are ready. They are labelled Stoddle pick, never count as books you own, and can't be lent or shared. Picks you already have stay where they are.
- **Reading goals** (user's request): up to four, each optional: books in the year, new authors in the year, days a week and minutes a day. You set them when you like, a question to a page: Stoddle never asks by itself. You drag the number instead of typing it. Me shows a ring for each goal under the calendar, and Shelf's View more lists them. From late December to the end of January the round button at the bottom takes turns with the year: tap the year to see your goals, or hold the button for the tabs. Once you have been through the questions, the year goes. In the questions, tap an answered gem to go back to it. Change them any time in Settings → Reading. A books goal from before is kept. Goals stay on your phone.
- **Search for a book** (user's request): a magnifier beside Shelf's dial, and **Find online** in Add a book. Your own shelf shows as you type. Tap Search to find any book on Open Library by title, author or ISBN: five at a time with their covers as you scroll, and **Show more** after every 20. Tap a book to see its cover and what it is about, choose a shelf and add it. One you already have opens your copy.
- **Your copy** (user's request): a book you own keeps its own cover, whichever one it wears. When another cover is on, a small round button at its corner shows your copy; tap it to put your copy's cover back on. With it on, a tap on the cover opens **Your copy**: photograph its front, spine and back, write where it came from, and set its condition. It all stays on this phone and in your export.
- **Photograph a book** (user's request): a frame on the camera shows where the cover, spine or back goes. Stoddle looks for the book's corners in the photo, and you check them: drag a corner, or drag inside its small square, which is zoomed in, to place it exactly. The picture is then straightened. It works for photos you take and photos you choose, for your copy's sides and for any book's cover. Your copy's spine sets how thick its 3D book is.
- **Open your copy**: tap the page edges of the 3D book, or the book on Your copy, and it opens. Its pages turn with a drag, a tap or the arrows: where it came from, what the friends who borrowed it left, by page, and an empty page for the next reader.
- **The 3D book flies** (user's request): it lifts off Shelf, turns on its way and lands with its spine showing, and goes back the same way. Page tabs, strips and sticky notes that hang over a page's edge stick out of the closed book, and on Shelf too, while it wears your own copy's cover. There are no hollow parts from any side. A book you own gives off a faint light of its cover's colour.
- **Your copy counts what it holds** (user's request): quotes, words and pages. Tap Quotes or Words to pick which are pages in the book. Its photos are on **Edit book**.
- **Draw on your pages** (user's request): a pen, a highlighter and an eraser, on blank and scanned pages and on photos.
- **Photo of a page** (user's request): keep a page with a doodle on it as it is, straight from the camera.
- **Lend a book with what is in it** (user's request): your friend gets your copy's cover, spine and back, and the pages, quotes and words you tick. They can open it and add pages, and can't change yours. When the book is back, what you lent goes from their phone.
- **Give back with your pages** (user's request): choose which of your pages go with the book, whether later readers may see what you left, and whether with your name. The owner can take anything out of the book.
- **What you send arrives**: anything lost on the way goes again when you next meet. The lender sees what has reached their friend. A friend on 1.1 still gets the cover.
- **Your own pages** (user's request): add pages to a book you own. Scan one and tap **Add to your copy**, as text or as a photo, or tap + inside the open book for a blank one. Type on it, highlight in four colours, and stick on notes, page tabs and strips. Everything is saved, and shows in the 3D book among what your friends left. A photo of a page is kept only when you choose it, and leaves your phone only if you tick it when lending the book or giving it back.
- **Join two copies of a book** (user's request): when a book in a pasted list is on your shelf already, tap it and choose **Join with my copy**. It stays one book, with both ISBNs. Edit book lists the ISBN of each copy joined, also after merging a book that is on your shelf twice.

- **Feel what happens** (user's request): setup ticks from step to step, a 3D book knocks as it lands, and so does a book you move to another shelf. A light double tap says a friend's book, page or message has arrived. Choices are felt more firmly. The Haptics switch turns it all off.

- **See a lent book go across** (user's request): lending says how large it all is and about how long it takes, before you offer it and before your friend says yes. Then both phones show how far it is, ask you to stay near, and say when both know it has arrived. Leave the page and a small ring carries on. Pages going back show the same.
- **A sign that a circle is catching up** (user's request): a small ring turns while your circle's news comes in from a phone nearby.

- **Swipe to answer in Notifications** (user's request): swipe a request right to accept it, or left to decline.
- **Hide your phone from people nearby**: **Let people nearby find me**, in setup and in Settings → Privacy, now hides the phone itself when it is off, not only your name. Two hidden phones never find each other, even when you're friends, so the first Start sync asks once. The switch is also on My code, Add a friend and New message while you're hidden.
- **A note that sync waits for you**: shown once, if you had Stoddle before.
- **Take back a message**: while a message to one person waits on your phone, **Take back** stands beside it. It asks first, and one already on its way may still arrive.
- **Colours in Notifications** (user's request): each one has a ring in its kind's colour: a book, a message, a request, a meetup or Bloom.
- **Why sync is off stands above the buttons** (user's request), and goes up with the tabs while you hold the dial.
- **Smaller notifications, all one size** (user's request), with a tick and a cross to answer.
- Add friend lists the requests waiting for you, and Join a circle your invitations.

### Changed
- **Sync starts when you say** (user's request): Stoddle looks for phones nearby only after you tap **Start sync**, until you stop it or close the app. If something needs a phone nearby, it asks first. Your friend has to start it too. Messages you write meanwhile wait and go once sync is on for both. While it is off, the two lines behind the dial are red on Circles, Messages and Events, and one tap on the label there starts it.
- **One page to edit a book** (user's request): its covers, details, your copy and its photos, the page you're on, your rating, its lists and Remove are all on Edit book. The pop-up is shorter: log, finish, move or edit.
- **Your covers keep clear of the book** (user's request): on a book's page its other covers and the plus are small, at the edges of the screen. Swipe, and one grows into the middle.
- **Adding a friend is quicker** (user's request): pick who, then see on one page what they will see and for how long. You can take a request back, and a request you get opens to their card.
- **My code and a circle's code look new** (user's request): your picture, your name and the code on one card, with **Scan** beside it for a friend's code. A circle's code wears the circle's colour or its painting.
- **Hold any cover for its menu** (user's request): on Me, in a circle, in Search, on a book's page or in 3D, just as on Shelf.
- **A book you lend moves to the Lent shelf** (user's request) when your friend accepts it, and goes back to its own shelf when it is home, just as it was.
- **A book's page is calmer** (user's request): the book in the middle, its other covers stacked beside it, and a plus for a new one. Tap the stack to open it out and choose. A copy you own stands beside them in 3D, always by itself.
- **Peel off the old cover** (user's request): the plus finds one new cover for 20 Bloom. Pull the old cover off by its corner to see it, then use it or keep the old one. If it doesn't load, no Bloom is spent.
- **Covers have no rarity** (user's request): Common, Uncommon, Rare and Legendary are gone. Every cover opens the same way, for the same 20 Bloom, and the ones you opened stay.
- **Book details say what kind of book it is** (user's request): its genres, up to three, then a few subjects in plain words. For a book looked up before, tap Look up details again to get them all.
- **The small buttons round the dial stay** (user's request). They no longer fade after five seconds; scrolling down still tucks them away, and scrolling up brings them back.
- **The dial starts with Shelf, then Messages, Circles, Events and Me** (user's request). If you have moved your gems on Me → Dial, your own order stays.
- **Every menu in one style** (user's request): each pop-up menu is now a list with icons, with the book's cover or the person's picture beside its title. What is chosen now has a tick, and long lists scroll.
- **Your books wear their tabs, strips and sticky notes everywhere** (user's request): in menus, lists, Me and Log reading, not only on Shelf.
- **Condition is a bar you slide** (user's request), from New to Well read, in five stages. What you set before stays.
- **Edit book** (user's request) shows the book's cover beside its title and author, which change as you type.
- **A clearer Edit menu** (user's request): the book's cover stands beside its title, each choice has an icon, and the list takes less room. It says the shelf the book is on.
- **A new demo** (user's request): six books, two circles and eight messages show everything once, and it is ready at once, with covers coming in afterwards. It doesn't ask for notifications or celebrate anything. **What the demo shows**, in Settings, lists what there is and where to try it. Removing it still leaves everything of yours.
- **A scanned page reads as plain text** (user's request): flowing paragraphs without gaps between the lines, with split words joined and the page number and running title left out. Tap anywhere to type. Select a passage to keep it as a quote, or one word to save it or look it up. A kept quote opens in the same kind of field.
- **The same Back arrow on every page** (user's request): a book's view, opening a cover, Scan a page, Log reading and setup now have the round arrow at the top left that the other pages have.
- **Log reading**: Back keeps your session waiting. **Discard**, at the top right, throws it away and asks first; it shows only when there is something to lose.
- A screen reader's escape gesture goes back on these pages.
- **A new voice** (user's request): the app's words are quieter, warmer and plainer on every screen, in notifications, questions and errors. Covers are opened, not unlocked, and your books live on your shelf. Errors say what happened, what to do, and whether anything was lost.
- **Reset this phone** now says all that it deletes: books, sessions, notes and profiles, as well as circles and messages. What it does hasn't changed.
- **New fonts** (user's request): text is set in Montserrat, and the app's headlines in Philosopher.
- **Shelf has more depth** (user's request): a soft shadow falls under the curved line below Reading now, and every book has a little more shadow behind it, the same on iPhone and Android.
- **A circle's painting behind Reading now** (user's request) runs crisp to both sides of the screen, without the fades, and ends at the curved line.
- Updated the nearby sync SDK to 0.36.0, with fixes to how messages are sent again and to a removed member's waiting messages, and the app's other libraries to their latest small updates.

### Fixed
- **A new message bar** (user's request): the field, Spoiler, send and the plus, or the chapter in a circle, sit together in one rounded card, with a gap over the keyboard while you type.
- **The rings round your friends' pictures are whole** (user's request): their right and bottom edges are no longer cut off.
- **Stoddle leaves watches and earbuds alone** (user's request): it no longer connects to Bluetooth devices nearby that aren't running Stoddle.
- **Names of people nearby come through**: your name is sent again until it reaches the other phone.
- **Lending no longer gets stuck between two phones**: both now agree on whether a book is lent, also when an offer is taken back just as the friend accepts it. A cover that didn't go the first time goes again by itself.
- **A borrowed book is on your shelf once**: the same copy lent to you again goes on where it was, and a double from before is tidied. A book you logged reading in is never removed.
- **Shelf never shows one book's cover with another's title.** When the book in the middle left Reading now, or another shelf's book was chosen, its title could stay under the next book's cover. The book beside it now takes its place.
- **Goal numbers are whole.** Their right side was cut off.
- **Drawing and adding are apart.** While you draw on a page, nothing can be added or moved, so moving a sticker no longer draws a line.
- **A tap on a 3D book never opens its flat cover.** It opens your copy, or the pick's pages.
- **Setup looks as it was drawn**: each choice is a card of its own, and the steps have their own icons.
- **Stoddle picks** sit below Reading next, and open with a tap on the book.
- **Joining two copies of a book** keeps the cover found by its ISBN, and the other one to switch to. A cover you photographed stays on.
- **Your copy's Edit** has its condition too.
- **The camera's guide** for a cover, spine or back is a dashed rectangle.
- **Shelf's arrow stays where you tapped it** (user's request): it turns to point up, and closes the details from there. There is still one after the details too.
- **The bar under the middle book** sits a little lower on the smaller shelves, clear of the tabs and notes at a book's foot.
- **Long publisher names** are shown in full.
- **Getting your shelf ready**: the books stay flat and come in faster.
- **Setup's page of Stoddle picks** says what they are: chosen for you, from the genres you like.
- **Less trying in vain**: a lent page the other phone never confirms is sent five times, then again when you next meet. Sync that keeps stopping waits longer before each new start.
- **Your copy**: some books you own had a cover but no copy of their own, so they stayed flat. They now get it.
- **Android is much smoother.** Shelf redrew every book's shadow for each frame, at about 20 frames a second. Now each is drawn once, and the 3D book does less work as it opens.
- **Bluetooth off** shows within two seconds on Android, by the mist and in words. On Circles and a circle's page the words were hidden behind the status bar.
- **Names nearby**: with Visible nearby on for both of you, your names show soon after you meet. A greeting that got lost, or came before the other phone had it on, used to wait ten minutes, and only a tag showed.
- **An offer you take back stays with you**: if your friend's phone hasn't had it yet, the offer is dropped instead of arriving and then going away.
- **Lending a book** sends your friend your own copy's cover. It used to send whichever cover the book was wearing.
- **Pages that come back with a book**: both phones say how many are still on their way, also once the book is back, so you don't part too soon.
- **Show the page I'm on**: a switch on a borrowed book, on at first. Off, your friend no longer sees how far you are.
- **Lending a book** always lists the pages, quotes and words you can send with it, also when the book has none yet.
- **Finish a page when you're ready**: a page you write is a draft until you tap Put in the book. So is a quote you type in your copy's Quotes. You can leave either halfway. Drafts are never lent or shared.
- **Brighter profile pictures**: Sunflower, Sky, Peach, Pink, Lilac, Leaf, Aqua and Lime. Yours changes to its new shade by itself. A friend still on 1.1 sees the old one.
- **Setting up Stoddle asks two more things**: whether it may look books up online, and whether people nearby see your name, emoji and colour (on at first). If you already use Stoddle, nothing changes.
- **What came back**: after you tap I have it back, you see what your friend left in the book and tick what to keep. Nothing goes in the book until you say so, and what you untick is deleted from your phone. Your friend keeps theirs.
- **Borrowed, a new shelf** just above Lent: the books friends have lent you, and who each is from. They stay on Reading now too.
- **A borrowed book is your friend's own copy in 3D**, with their tabs and pages, and says whose it is. Its cover can't be changed.
- **A book a friend lends you is a book of its own, in their cover** (user's request), also when you have the same one in another cover. Your copy, its page and its history stay as they are. The lent one keeps their cover after it goes back. It used to take the place of your own copy, in your cover.
- **iPhone**: choosing or taking a photo for a book's cover crashed the app. Both now work.

## [1.1.0]: 2026-12-21 (build 38, beta 2)

The same code as build 37, under a new build number. Build 37 was expired in TestFlight before external testers got it, and Apple doesn't reuse a build number. Its notes are below.

## [1.1.0]: 2026-12-21 (build 37)

### Added
- **Scan a page**: for a book you own or are borrowing, photograph a page and Stoddle reads its number, its lines and its words. Tap lines to keep a quote, or a word to save it or look it up. The page number is on a dial you can turn or type, and text can be corrected in its place. With two pages in view you choose one. It opens from Words and Quotes in Log reading and in a book's view, where the timer goes on and Done turns the disc to the page. In Edit book, the camera beside Pages reads a missing page count off the last page. English, Hindi and Marathi are read on your phone, and the photo is deleted straight after.
- **Paste a list** (Import a library): paste titles or ISBNs, one per line. Stoddle finds each book, and you choose a shelf for each one before adding them.
- **Your shelf gets ready while you watch** (user's request): after an import, your own covers drift by with the time left. Once the covers on Shelf are in, you can open the app and the rest keep downloading, even after Stoddle was closed.
- **Send feedback** (Settings → General): write to us by email, on Google Play (Android) or on GitHub. Each opens another app, and nothing goes until you send it there. Reviews on Google Play are public.
- **Crash reports you choose to send.** If Stoddle closes unexpectedly, it asks once at the next launch. You see the whole report first, without addresses, file paths or quoted words, and it is deleted whatever you answer.
- **A calendar of the days you read** (user's request): on your profile, with your streak beside the month. Tap a day to see what you read, and swipe for earlier months. Your current reads are under it, with how far you are in each.
- **Any emoji as your picture** (user's request): tap + beside the ten in Picture and choose one from your keyboard. The ten are now drawn at one size. Friends on an older version see your initials.
- **Remove the demo** (user's request): Settings has one button that adds the whole demo, with a bar showing how far it is, and then removes it. Demo books you've used stay, without the made-up reading. Under it, one button adds and removes Stoddle picks.
- **Reading stats** (user's request): tap View more stats under the calendar on your profile to see which days and hours you read, your usual and longest sitting, and how fast you go in short, medium and long ones. It looks at the last 12 weeks. Hours and sittings come from sessions you timed.
- **This book's story** (user's request): the book view draws the page you were on over time, with each sitting, how it felt and the quotes you kept. Tap or slide along it to see one. For a book you're reading, it says between which dates you may finish.
- **Change Page…** (tester's report): a book's Edit menu now sets the page you're on, forward or back. Your logged sessions stay as they are.
- **Log reading from any book** (user's request): the **Log reading** gem now shows in every book's view, not only for books on Reading now. Saving moves the book to Reading now, and the page says so first. A finished book asks whether you're reading it again: **Read Again** starts at page 0 and keeps your earlier dates and rating, and **Keep on Finished** saves only the session.
- **History in the book view**: every session you logged for the book, at the foot of its page. Tap one to change or delete it.
- **Merge a book that's on your shelf twice** (tester feedback): Shelf says so under Reading now. One book stays, with everything from both: sessions, dates, ratings, reviews, quotes, words and covers. Keep Both if they really are two books.
- **Adding a book you already have** now opens your own copy instead of making a second one. If the page count differs, or it's another edition, Stoddle asks.
- **Many quotes in one session** (user's request): on Log reading, type a quote and tap Enter or **Add quote**. It is kept with the book and the field is ready for the next one.
- **From your shelf** (1.1, tester feedback): creating a circle, or adding a book to one, can pick the book from your shelf. It fills in the title, author, ISBN and pages, and your copy is linked to the circle. Typing a book in still works, and a new circle's book can have an ISBN.

### Changed
- **Import a library is a short list** (user's request): tap Goodreads, StoryGraph, Another phone or Any other file for step-by-step help with getting your file and what comes across.
- **Covers and page counts come by themselves after an import**, as Internet lookups allows. The covers on Shelf come first.
- **The name on the open dial is easier to read** (user's request): it sits lower, just over the gems, and the mist slowly rises behind it.
- **Dialogs at the bottom are easier to read** (user's request): a larger title and message, set apart from each other, with more room round them.
- **Your profile has a new layout** (user's request): a smaller picture beside your name, and an edit button on it for your default profile, What others see and Friends.
- **No profile photos** (user's decision): your picture is an emoji or your initials. If you had a photo, your profile goes back to one of those and the photo is deleted from the phone. You can still photograph a book's cover.
- **Shelf is tidier** (user's request): each shelf's heading has a small coloured icon of its own, Reading now stands out as the main shelf with the others a little smaller under it, and it takes less room.
- **The dial's label is clear of your thumb** (user's request): while you hold the dial, the name of what you're pointing at shows above all the gems. On a tab's own gem, such as Scan a book, it shows the tab's name too.
- **The book scanner tells you what it sees**: a box under the camera says whether it is looking, can't read the barcode yet, has the ISBN, is finding your book, or what went wrong and what to do. The mist behind the dial takes the same colour. Tap to focus, turn on the light, and tap Type it in whenever you like. If Open Library can't be reached you can try again without scanning twice.
- **New fonts** (1.1, user's request): all text is set in Vollkorn, a warm book serif, a little larger than before. The onboarding titles and the name under Log's logo are in Young Serif instead of blackletter.
- The logo appears in the centre of the page, above "You're in.", at the end of onboarding.

### Fixed
- **Scan a page** said "Can't read this page" as soon as you took the photo, on Android and on iPhone: the camera closed before the photo was taken. It now stays open until the photo is in.
- **Accents in files from older Windows programs** are read correctly when importing.
- **The demo keeps your yearly goal**: adding it used to change the goal to 24.
- **Reset this phone clears everything**: loans, and circle invites and join requests still waiting, used to stay after a reset.
- **Locking the phone no longer stops the reading timer** (user's report): on the Log reading page, the timer keeps running when the phone locks, by itself or by you, however long it is. Stoddle used to ask the phone whether it had locked, and lost the time when the phone couldn't say. Leaving the page still pauses it until you're back.
- **You can go back a page** (tester's report): one log that went too far used to hold the book at that page for good. When you log from an earlier page, Stoddle now asks whether to move your page back or leave it.
- **Read It Again starts at page 0**, instead of the last page, where nothing more could be logged. The first read's sessions, dates and rating stay.
- **Scanning a book with more than one barcode**: the scanner looks for the ISBN among every barcode in view and ignores the price and shop ones. It used to look only at the first.
- **No usage metrics to Google on Android**: up to 1.0.0 the Android app read barcodes with Google's ML Kit, which comes with a part that sends Google metrics about how it is used. Stoddle now reads them with ZXing, which is open source and sends nothing, and ML Kit is gone. Scans and camera pictures were never part of the metrics, by Google's terms. iPhones never had it.
- **A circle's book no longer appears on your shelf twice.** A book you type in, or start with "I'm reading this", uses your own copy when the ISBN, or the title and author, and the page count match. When only the page count differs, Stoddle asks if it's the book on your shelf. Copies already on your shelf twice can be merged: see Added.
- **Sheets with a lot of text scroll** instead of running off the top of the screen at large text sizes.
- A book on Finished isn't moved without asking: making a circle with it asks if you're reading it again, and your earlier dates and rating are kept.

## [1.0.0]: 2026-12-16 (build 36, beta 1)

Beta 1 of 1.0.0 on TestFlight, for internal and external testers. The `v1.0.0-beta.1` tag moved here from build 35.

### Changed
- **Reading now's middle cover stands out** (user's request): the book in the middle of the Reading now shelf is a fifth bigger, and the covers beside it stand back to make room. The size follows your thumb: a cover grows as it slides into the middle and shrinks as it leaves. The other shelves are unchanged, and with Reduce Motion the shelf stays a straight row.
- **Stoddle picks are curated for you** (user's request): Add Stoddle picks now fills your shelves from the genres you chose, up to 50 books: the best of each genre first, then the next best of each, until 50. The list was checked book by book against Open Library, so each pick comes with its right ISBN, cover and page count; books Open Library couldn't confirm were left out. Picks still spread over Reading now, Finished, Didn't finish and Want to read as examples, and Settings → Reading still removes them.
- **Choose at least two genres** (user's request): onboarding's "What do you read?" has no Skip and needs two genres, and a profile can't go below two.
- **Books know their Open Library ID** (user's request): a book keeps the Open Library work it was found as, so later lookups ask for that exact work instead of searching by title. Edit book shows it and lets you change it, the same way as the ISBN.
- **Change a book's ISBN** (user's request): Edit book's ISBN is now a field you can type in, for any book. Saving a new one asks first, and for a book with a cover offers **Change and Find Cover** or **Change, Keep Cover**. The book's details and cover are then looked up by the new ISBN.
- **Every binding says why** (user's request): under the title of a book still showing its binding, and in Settings → Covers, including "No ISBN, and Open Library has no cover under this title. Add the ISBN in Edit Book."
- **Android's nearby notification speaks plainly** (user's request): it now reads "Keeping your circles in sync nearby", its button is **Stop** and its channel is **Nearby sync**, instead of talking about listening.
- **Import says exactly what comes across** (user's request): Goodreads and StoryGraph each have their own section on the Import screen. It gives numbered steps, from the export page to Import (Goodreads: Export Library; StoryGraph: Generate export), then says what Stoddle takes from the file, which pile each shelf or status goes to, and what stays behind. It also warns that Goodreads' account data download has no authors or ISBNs.

- **Unlocking a cover needs no internet** (user's request): a book's **Find more covers** card, the dotted card to the right of its cover, downloads three of its locked edition covers, with a progress bar in the card and on the details gem. The cover pull then offers those three, and opening one sends nothing, even offline or with Internet lookups set to Never. Nothing downloads unless you tap the card; when you've opened them all, the card comes back. The cover pull shows three posters, down from five.

### Fixed
- **Covers show on Android** (user's report): covers downloaded on Android phones were never kept, because Android hands the downloaded image over without saying it's a JPEG or PNG and Stoddle took it for something else. Stoddle now reads the image's type from Open Library's answer, so covers appear on Android as on iPhone, and books that were waiting for one fill in on their own.
- **Slow covers are no longer "not found"** (user's request): many covers come from the Internet Archive and take several seconds. Stoddle now waits up to 30 seconds for a cover and asks again twice, and a cover that still doesn't come is tried again later, instead of the book being marked "Open Library has no cover for its ISBN yet" and left for a day. It also tries every edition's cover rather than three, then a book with the same title as a last resort, and one slow book no longer stops the covers of the books after it, or of your other circles.
- **A book never goes back to its binding** (user's request): Edit book's **Remove Cover** puts the next cover the phone holds on (an unlocked or earlier cover, or the circle's), or looks one up online; if there is no other, the cover stays and Edit book says so. Covers taken off before come back, and Settings → Covers no longer has Bring back removed covers. A circle's cover now goes on your copy of the book straight away.
- **Covers come in Shelf's order** (user's request): Reading now first, then Reading next, Want to read, Finished and Didn't finish, the books Shelf shows before the rest. Each cover appears as soon as it arrives, including during Get covers and page counts.
- **Covers keep coming on Android with the app closed** (user's request): a quiet "Getting covers · 4 of 40" notification with a progress bar shows while three or more covers are on their way, and disappears when they're done. On iPhone they pause while Stoddle is off screen and carry on when you come back, instead of failing with "Open Library couldn't be reached".
- **No book is given up on** (user's request): when Open Library can't be reached, Stoddle keeps trying (30 seconds, 2 minutes, 5 minutes, then every 10 minutes, and at every launch). A book it has no cover for is looked for again once a day, or straight away when you change its title or author.
- **Adding the demo no longer freezes the app** (tester's report): the demo puts a waiting reading session away, and the Log reading tip started on that hidden page, off screen, while holding every tap, and again at every launch. Tips now wait for their page to show, and a tip card is always on screen: a tip whose target is off screen sits in the middle instead.
- **Events no longer freezes the app**: opening Events for the first time, with no meetups planned, left the screen and the dial unresponsive. Its tip card had no room beside its target and was drawn off screen, while the tip still held every tap. A tip card that fits beside neither side of its target now sits in the middle of the screen.
- **Log shows one progress bar**: the Reading shelf drew a thin bar under the middle cover and a second, bigger one under the title and author. Only the one under the title stays, now thin and shorter, beside its page count. The book view's bar matches it.
- **Circles show what they hold with Bluetooth off**: with Bluetooth off or not allowed, circles lost their books, members, reading and meetups, because the mesh's store only opens once sync starts. Stoddle now keeps the last copy of each circle on the phone and shows it while sync is off. Only the dial's mist turns red. The copy never leaves the phone, isn't exported, and is deleted when you leave the circle.
- **Covers come even while Open Library's search is down** (user's request): a book with an ISBN now gets its cover straight from Open Library's covers server, which kept working while the rest of Open Library was refusing phones. That is why many phones showed "Open Library couldn't be reached".
- **Covers are looked for at every launch**, not only when Shelf opens. Stoddle picks' covers come with them. When Open Library can't be reached, Stoddle tries again on its own while the app is open: after 30 seconds, 2 minutes, 5 minutes, then every 10 minutes.
- **A cover on the phone always replaces a binding**: an unlocked cover goes on a book that has none straight away, and any book still on its binding wears a cover the phone already holds for it (an unlocked cover, or its circle's).
- **Books titled only with numbers**, such as "1984", "2001" or "11/22/63", are no longer skipped when a file is imported.
- **Big libraries get their covers without hitting Open Library's limits** (user's request): Get titles, covers and page counts now asks about 20 books in one request instead of one each, and fetches their covers by cover id, which Open Library doesn't limit. The cover search also asks Open Library one question less per book. Looking for covers in the background goes at 1 request a second, and anything you look up yourself goes first. Stoddle now tells Open Library how to reach its maker, which Open Library rewards with a higher limit.
- **A reached limit says which one**: when Open Library's request limit, or its limit for covers by ISBN, is reached, Settings → Covers, Import and lookups say so by name, and Stoddle tries again in a few minutes. Before, a book refused by the covers limit could read "Not on Open Library yet" and wait a day.
- **Importing again fills in what your books are missing** (user's request): a book already in your library now gets the author, ISBN, page count, rating, review and reading dates it doesn't have yet from the new file, and its real title in place of "ISBN 978…". Nothing you have is changed, and the book stays on its pile. Before, those books were skipped, and a book imported without an author (such as from Goodreads' account data download) came in a second time. The preview says what will be filled in, and a file with nothing new offers **Fill in**.

## [1.0.0]: 2026-12-15 (build 34, beta 1)

The first public version, as a TestFlight beta. Everything up to 0.18.0 is part of it.

### Added
- **Import any file** (user's request): Import a library now takes any file, or several at once: a CSV or spreadsheet with any columns (or none), an Excel workbook, a JSON file of any shape (such as the files in a Goodreads data request), XML or HTML, or a plain list of titles or ISBNs, one per line. Stoddle finds each book's title and ISBN, and its author, pile, dates, rating, review and pages when the file has them. The same book in two files becomes one. The preview says what the files held. A book a file gives only the ISBN for comes in as "ISBN 978…" until **Get titles, covers and page counts** looks its title up on Open Library, as Internet lookups allows.

### Fixed
- **Covers never call a binding done** (user's request): Settings → Covers now counts every book, Stoddle picks too, and lists each book still showing its binding with why: not on Open Library yet (Stoddle keeps looking), Open Library couldn't be reached, waiting to be looked up, or you took its cover off. Tap one to open it and add a photo or pick an edition. **Find missing covers** also gets the picks' covers, and never says every book has a cover while one is still a binding.
- Importing two books with titles in another script, such as Marathi, and no author no longer skips the second as already in your library. Books an earlier import skipped this way can be imported again.

## [0.18.0]: 2026-12-14 (build 33)

This is the 0.9.2 to 0.18.0 work. It leads up to 1.0.0, the first public version.

### Added
- **Built with Offline Protocol** at the very bottom of Messages, Circles and Settings → General → About, with Offline Protocol's logo: Stoddle's nearby sync comes from their SDK, and their permission to ship Stoddle on the App Store (`LICENSE-EXCEPTION`) asks for it.
- **Report** someone from their page, or by holding their conversation in Messages: they're blocked on your phone, and your mail app opens a draft to Stoddle to say what happened.
- **Source code** in Settings → General → About opens Stoddle's public repository on GitHub in your browser, only when you tap it.
- **The mist shows how nearby is doing** (user's request): on every screen that works with readers nearby (circles, Messages, meetups, Friends and lending), the mist behind the dial turns red while Bluetooth is off or not allowed, and stays red when you scroll. It turns amber while sync isn't running and is trying again, and green for a moment once it works again. Other screens keep the usual mist. The colour runs through the mist as two ribbons that cross and swell like a tide, and a small capsule above the dial says why, such as "Bluetooth is off". Tap it for the fix.
- **Numbers that lead you there** (user's request): when something new is under one of the dial's gems, the gem shows the number, and it moves on to the item under it that holds it: from Shelf to its Notifications bell, say. Each thing counts once, where it opens: Bloom on Shelf, circle chats, invites and join requests on Circles, direct messages, friends and loans on Messages, meetups on Events and friends to review on Me. The bell's list still shows everything.
- **Mist behind the dial** (user's request): a soft curve of mist lies along the bottom of every screen with the dial, so the dial stands clear of what's behind it. It drifts slowly to the left all the time, clears as fast as you scroll and slowly gathers again when you stop. With Reduce Motion it holds still. Lending's pages now end above the dial too.
- **Covers in Settings** (user's request): Settings → Reading → **Covers** shows how many of your books have a cover and how many still show their binding. **Find missing covers** looks them all up again now, and Shelf looks again each time you open it (at most every ten minutes for the same book). If you took covers off in Edit Book, **Bring back removed covers** gets them again. A cover you already have is never replaced, and with Internet lookups on Never nothing is sent.
- **Messages and notifications, quicker and surer** (user's request): messages, friend answers and loan steps go before background syncs, so they aren't stuck behind them, and a friend coming in and out of range no longer resends every loan each time. Messages are handled in the order they arrive (a friend's yes before the loan offer behind it), and a message held for someone out of range reads "Sends when they're nearby". New notifications under Requests: a friend saying yes, and each loan step (an offer, your friend taking the book, giving it back, getting it back). On iPhone Stoddle asks to send notifications at the end of setting up, or once at the next launch if it never asked, so you get alerts even if you've only received messages. Stop in Android's "Listening" notification now pauses only until you open Stoddle again. The Debug screen shows how long each message took to become a notification.
- **Circles keep up better** (user's request): an invite to a circle, or someone asking to join yours, still waits after Stoddle restarts, and an invite you accepted goes as soon as that reader is nearby, even after a restart. Being removed from a circle tidies up like leaving it. Changes to a circle's books, settings and meetups are sent at once. Someone who joins later still gets the quotes and covers a member shared before leaving. A circle message that can't go yet reads "Sends when they're nearby" instead of "Sending", then Sent and Delivered. If part of a circle grows too big to sync, the circle says so.
- **Circle covers travel with the circle** (user's request): a circle book's cover now goes over Bluetooth to every member, including anyone who joins later, whatever it came from: Open Library, a cover you unlocked, or a photo you took. Every member sees the same cover, and the cover someone shares from their book takes over. Members with Internet lookups set to Never get them too. If nobody nearby has it, Open Library fills in, unless lookups are Never. Sharing another book's cover no longer replaces the first one's.
- **Circle books get their covers too** (user's request): every circle's books get their covers by themselves, the open circle or not, including a circle's first book, found by its title and author when it has no ISBN. Your own copy's cover shows first, with nothing sent. Home's circle cards show covers members shared, and starting a circle book brings its cover to your Shelf. Circle info no longer has Get cover.
- **Every book gets its cover** (user's request): a book showing the plain binding now gets its cover as soon as Open Library has one. It happens by itself, on Shelf, when you're back online and when you open the app, with Internet lookups on Ask Each Time or Always Allow (only Never sends nothing). Books with no ISBN are found by title and author. Opening a book that has no cover fills it too. A cover you already have, or your own photo, is never replaced, and a cover you take off in Edit Book stays off.
- **Permissions & Sync** (user's request): a new page in Settings shows how nearby sync is doing and everything Stoddle needs from your phone: Bluetooth, Bluetooth access, camera, notifications, your connection and Internet lookups. Tap anything that's off to allow it, or to go to your phone's Settings when only they can change it. **Restart Sync** starts sync again. While something is in the way, a red row tops Settings.
- Stoddle now notices when Bluetooth is off and says so: a red line on Home, Messages, circles and chats, and the phone's own alert when you try something that needs readers nearby (sending, inviting, joining, adding a friend, lending, checking in), with **Turn On** on Android. "Nobody nearby" says why too.
- Refusing Bluetooth no longer locks the app: your library works without it, and sync starts by itself as soon as you allow it, even straight back from Settings. Sync also tries again by itself when it fails to start, and restarts if it stops.
- Looking a book up now says why it didn't work: offline, Open Library too slow, Open Library not answering, or (on iPhone) mobile data off for Stoddle, with a way to Settings. With Internet lookups set to Never, asking for one says so and opens the setting.
- Stoddle is for iPhone only, always upright.
- **A new home-screen icon** (user's request): just the three readers and their ring, in black on paper, with no disc edge or black round them.
- **Log reading's disc, clearer** (user's request): the pages and minutes rings are two tints of your theme's colour, apart, each with a soft shadow. The disc is a little taller, so the rings sit higher, and the buttons follow their curve instead of sitting under them. ▶ is a round button with **Start reading** under it, which gives the row room on narrower Android phones.
- Fixed: Log reading's rings now show their tick marks and numbers, which slide as you turn. They were drawn off screen, in two huge images that could close the app on Android on a wide screen.
- Fixed: on Android, turning the phone sideways stopped the app. The app now stays upright, as it does on iPhone.
- Fixed: on Android, pages such as Me, Messages, Settings, Events and a circle's info started up under the status bar and the title.
- **Stoddle picks** (user's choice): an empty Shelf offers 17 books we love, a few on every shelf, so you can see Stoddle full: four on Reading now with their progress, five on Want to read, four Finished with ratings and four you Didn't finish. They don't count in your stats or your export. Their covers download once, by themselves unless Internet lookups are Never, and stay on your phone. Read, rate, move or change one and it's yours; Settings → Reading → **Remove Stoddle picks** takes away the rest.
- **Walkthroughs** (user's request): after onboarding, a short walkthrough shows how the dial, its tabs and gems work, over the real screen with a soft spotlight. More tips show up the first time you open each tab, a book or a circle, and when you reach something new: your first book on Shelf, your first Log reading, your first Bloom, your first friend, and holding a tab on the dial. Skip ends one; **No more tips** turns them all off. **Settings → Help** starts the walkthrough again, switches tips on or off, and replays any of them. The little "Log · More" hint under the Reading now cover is now one of these tips.
- **Sub-gems on a hold** (user's request): the dial's fan opens with just your tabs. Hold a tab's gem for a moment (you'll feel it) and its gems come out on the outer ring; then slide to any other tab to see its own straight away. In the tapped-open fan, long-press a gem. The gems resting round the dial on each screen work as before.
- **Lent shelf** (user's request): the books you've lent out show on a shelf of their own at the very bottom of Shelf, once your friend has accepted them, each with who has it. The book stays in its own pile too; tap it on the Lent shelf to see the loan: to whom, since when, Return by and how far they've got. The shelf hides when nothing is lent. Borrowed books keep to your own piles, marked "Borrowed from" the friend.
- **Log reading, redesigned** (user's request): the logging controls live on a slim **disc** at the bottom, under a quarter of the screen, that grows out of the dial. Turn its outer ring for the page you reached and its inner ring for minutes; a small drag steps one at a time, and holding your thumb out to the right keeps it turning, faster the further out, until you bring it back to the middle (left runs backwards), with ticks you can feel and a firmer one every ten and at the ends. Tap a number to type it, or "of 310" to change the page count. The timer waits for you: tap ▶ **Start reading** in the middle, then ⏸ and ▶ to pause and resume. Look up, Quote, Note and **Done** sit on the disc's rim. The page above is just the book, "From page N · Change" and the Words, Quotes and Notes tabs; scroll and the cover, title and author move into the top bar.
- Leave Log reading with something open and the dial shows ⏸: tap it to go straight back, hold it for your tabs as always. The session, with what you typed, is still there after the app is closed.
- **How was it?** After every session, an optional card asks how it felt and where you stopped. Skip leaves the session as saved. Editing an older session still has both in its Notes tab.
- Fixed: the Look up bar bounced in on Log reading.
- **Edit book, simpler** (user's request): just the cover and the book's title, author, pages and ISBN. Tap the cover to take or choose a photo, find one online, pick a binding or remove the photo. Save sits at the top right and lights up once you change something; Back asks before throwing changes away. Fetch Details Again is now in the Edit menu.
- Fixed: Edit Book did nothing when chosen from a book's own page on iPhone.
- Fixed: switching between Words, Quotes and Notes lost a half-typed word and the Undo for a deleted word.
- Fixed: Scan a book, Lend and + → Lend in a chat closed the app. The scanner is now a plain camera card with the hint under it, and slides in and out smoothly.
- **Lending** (user's request): lend a book you own to a friend. Tap Lend on the book, or + in their chat, and scan the copy in hand. They accept and it lands on their shelf as "Borrowed from you"; you see how far they've got whenever you meet. Set an optional Return by for a gentle reminder. They can Give back, choosing what to send with it (rating, review, quotes, notes, words); you mark it returned. The book's cover goes with it, phone to phone over Bluetooth.
- The app is now called **Stoddle**: "Offline Book Club & Reading Log". It installs as a new app; to bring your library over, export it from the old app (Settings → Reading → Export your data) and import that file in Stoddle.
- Scrolling now shows and hides a screen's own gems round the dial (user's request): they hide as you scroll down and come back as you scroll up or reach the top, then fade again after five seconds. Before, only a tap brought them back.
- The **Log** tab is now **Shelf** (user's request). Nothing else about it changes.
- Log reading is more compact (user's request): the cover sits beside the title, and under the wheels are **Words, Quotes and Notes** tabs. Quotes and Notes show this session's fields with the book's earlier ones below.
- The book view, tidied (user's request): the cover and title, a **Book details** row that opens everything else, the book's stats, then **Words, Quotes, Notes and Cover** tabs. A quote or note opens its session. Long lists show three, with an arrow for the rest.
- Earning Bloom is calmer: one soft pulse in the theme's colour from the dial, with the +N as before.
- Fixed: words bounced in as their list loaded, and had no lines between them.
- No more accent to pick (user's request): each theme has its own colour, and Old book is always blue. A profile's colour is now only the circle behind its picture, picked in its profile and seen by others like the picture; switching profile no longer recolours the app.
- Fixed: in a conversation with one person, the dial sat over the message field. It is hidden there now, as in a circle's chat.
- Messages: the search field sits right under the title, and unread conversations come first.
- The book view runs the full screen, with its **Log** back button floating over the page, so nothing is cut off as you scroll.
- Notifications, all made on your phone, with nothing sent over the internet: messages and circle chats (spoilers stay hidden), friend requests, invites and people asking to join, a reminder an hour before a meetup, and a daily reading reminder at your time that skips days you've logged. Tap one to open it. Settings → Notifications has Show previews, the reminder time and **Listen for messages in the background** (on). Alerts for messages need Stoddle open or in the background near your circles; on Android a quiet "Listening for your circles nearby" notification shows while it listens.
- The dial, polished (user's request): the line behind the gems now draws itself out from the middle as they leave, and its ends fade away past the outer gems. A lit gem glows softly with a short stretch of line in the accent colour under it, which slides to the next gem as your thumb moves, and the name above the dial cross-fades. With Reduce Motion the line and the stretch fade without drawing or sliding.
- Themes (user's request): Settings → Appearance → **Theme** offers Old book, Sky, Mauve, Sage and Lavender, each in light and dark. Each brings its own colours.
- Settings, laid out like iPhone Settings (user's request): the gear opens a search field, your profile and six categories, each with its own page. New: notification choices, About, Storage, Opening tab, Reset settings, your yearly goal under Reading, Blocked people and Permissions. Reset this phone moved to General → Reset.
- Fixed: after Reset this phone, Visible nearby stayed on until the app was restarted.
- More languages (user's request): onboarding and your profile now list 18 Indian languages. English and 13 of them show first; an arrow shows Sanskrit, Nepali, Konkani, Dogri, Bodo and the other languages. A book cover's edition in one of these Indian languages (Bodo apart) shows the language's name, and on a phone set to it, those editions come first among the covers.
- Messages (1.0.0): the People tab is now Messages, with a speech-bubble icon. One list with All, Unread, Direct and Circles filters; every circle is in it, wearing its own cloth colour, with the sender's name in its preview and an unread count pill. The strip ends in Add friend, and See all opens New message on Nearby. The pencil opens a New message screen with a To: field and everyone you've met by section (Nearby now, Friends, In your circles, Met before), plus a Nearby tab. A circle's chat is drawn in its cloth. "View in People" is now "View profile".
- The demo now covers Messages: conversations, circle chats, friends in every state and a blocked phone. Phones that already have the demo get Add demo messages in Settings.
- Prompts and errors that read like your iPhone's (user's request): going online asks **Allow Once**, **Always Allow** or **Don't Allow**; deleting, removing and leaving are confirmed from a sheet at the bottom; error messages say what happened and what to do, with no technical text. Deleting a conversation now asks first.
- Bloom, redrawn (user's request): the whole screen is a slowly moving gradient with everything in bubbles, short lists with **View more** for the full history and every way to earn, and back returns to wherever you opened it from.
- Fixed: Edit book came up blank from the book view, as a sheet over the dial with no way back, so Shelf and the other tabs couldn't be reached. It now opens full screen like the book view, with its own title and **Back** and the dial still showing.
- Bloom earned now shows on the dial (user's request): its face turns into the flower and the amount while a gradient glows out of it. It replaces the floating "+5 Bloom" pill.
- Choose your main profile (user's request): a restore that brings a profile asks which one is main, and any profile's page has **Make main profile**. The main profile is the one that can't be deleted, so after moving to a new phone you can keep your old one and delete the one made during setup. Profiles that shared a name get a number, and two profiles never share a colour or @handle.
- A new first screen for your library (user's request): the empty library offers **Scan your first book**, **Import a library** and **Add Stoddle picks**, a starter set of books that goes on Want to read, with "Or type a book in" under them. Its buttons no longer touch.
- Export your data (0.16.0): Settings → Reading → **Export your data** saves a file where you choose, with nothing sent over the internet. **Stoddle** holds everything about your reading (books, every read, sessions with their notes and quotes, lists, words, covers, unlocked covers, Bloom, the yearly goal) and the profiles you pick; circles, chats, messages and friends stay on the phone. **Goodreads** and **StoryGraph** are CSV files in each site's own export layout, ready to import there.
- Restore (0.16.0): **Import a library** also takes a Stoddle export, for example on a new phone. It shows what it adds, then Restore. A book already on the phone keeps everything it has and gets only what it is missing (sessions, quotes, words, earlier reads, list places, a cover); nothing is overwritten or deleted, and restoring the same file twice adds nothing.
- Blackletter titles (0.15.0): the onboarding titles are set in UnifrakturMaguntia. Tap Log's logo three times quickly for a small surprise.
- On Log, the progress bar under the Reading now cover now fades away with the title while you swipe the shelf (0.15.0).
- The Log reading screen, reworked (0.15.0): page and minutes turn sideways, with two fading numbers on each side; tap the middle one to type it. The timer moves the minutes wheel itself. The cover sits in the middle and scrolls away, leaving the title and author at the top; the keyboard never covers the field you tapped. Leave the screen and your log waits, behind a gem by the dial, until you come back; Cancel discards it. The timer counts while the Log screen shows, while your phone is locked from it, and in the dictionary or web search you open from it; nothing else. Timed reading earns 1 Bloom every 10 minutes, up to 10 a day.
- The dial's secondary nav on its own ring (0.15.0): a screen's own gems rest a little nearer the dial and fade after 5 seconds. Hold or tap the dial and they sit on an outer ring above the tabs. Rest your thumb on another tab and the ring shows that tab's gems, even for a tab you haven't opened yet; slide out onto one and lift to go there and do it in one move. With VoiceOver or TalkBack the gems stay, and the dial's actions list them.
- Log reading is full screen (0.14.0): the cover flies out and settles at the top left beside the book, its pace and edition. Turn the page you reached and the minutes on two wheels with a tick in the hand, like the alarm clock; no keyboard to log. It is made to stay open while you read: the nav dial stays with Look up, Timer, Note and Quote gems. A word you look up is kept in the book's words on the page you're on, and pops into the list. Typing a note or a word keeps the field above the keyboard.
- Log reading is a page (0.13.0): the book's cover zooms into view and a page slides up from the bottom. Type the page you reached and Save; the book's total pages sit greyed beside it, and a tap lets you change them (never below the page you've reached). The timer fills the minutes, or gives them on Save if you didn't type any. Your pace and the time left, the edition, and notes as before. It opens in place from everywhere you log: Log, the book view, Home, Circle and Chat. Swipe it down, tap above it or Cancel to close; with something typed it asks first.
- New words (0.13.0): keep words from a book with their page and meaning, on the Log reading page and in the book view. Look a word up in the phone's own dictionary (offline on iPhone), or search the web for it in Safari or the browser; the app itself sends nothing. Delete with a swipe, with Undo (migration 020).
- People is the messaging hub (0.12.0): **Waiting for you** above the conversations (friend requests, friendships to review, circle invites, join requests, and meetups that are new, changed or cancelled, with Accept and Decline); friends who aren't nearby follow the people nearby in the strip; hold a face for Message, Add friend or View.
- Add a friend without sharing a circle (0.12.0): People → **Scan a code** reads a person's code (Add friend, Message, Invite to a circle) or a circle's (Ask to join); Add friend offers Scan their code. Your code on Me says it adds you as a friend too.
- Visible nearby (0.12.0, Settings → Privacy, off by default): phones in range that don't know you get one encrypted hello with a profile's name, emoji and colour, so people nearby show by name; you see theirs only while yours is on, and they're forgotten when you switch it off (migration 018).
- The bell (0.12.0): a Notifications gem on Log with a count, opening everything waiting for you (People's notices, unread conversations, Bloom and cover unlocks); seen notices don't come back (migration 019).
- Every screen's actions are gems on the dial (0.12.0): Log (Notifications, Scan a book, Add a book), Circles (Create, Join), Members (Invite), Events (Plan a meetup), a meetup (Edit), People (New message, Add friend, Scan a code), a person (Message), Me (Settings, Your code), Friends (Add a friend), a list (List options). A gem can carry a count. No header buttons are left outside chats.
- The new logo (0.12.0): brushed readers on a brushed paper disc, on black, on every home-screen icon; the launch screens and Log show the new readers alone.
- Place a circle's painting (0.11.1): under the picker, previews of Reading now, the circle's card and the chat header; drag the painting in each to place it, Centre to reset. The whole circle sees it.
- Profile emojis (0.11.1): each profile picks one of ten emojis (📚 🦉 🐈 🌙 🔥 🌊 🍵 🌸 🚀 🎧) instead of a line symbol; a symbol chosen before shows as the nearest emoji.
- Circle backgrounds (0.11.0): eight public-domain paintings ship with the app. An admin picks one in Create circle or Circle info; only its number travels. It replaces the cloth on the Circles tab card, sits faintly behind the circle's header, and shows blurred behind Reading now on Log when the middle book is read in that circle. Photos you take can't be backgrounds.
- Chat-only circles (0.11.0): Create circle has Read a book / Chat only; a chat-only circle is for talking and meetups, with no book until an admin adds one.
- Share with circle (0.11.0): from a circle book's Edit menu, give the circle your quotes and thoughts, and the cover you wear when it is an unlocked edition (its Open Library id travels, never a photo). Members keep what you share even if you leave; Circle info lists it (migration 017).
- Owned (0.11.0): books you scanned, or whose cover you photographed, are owned, with a tag in the book view and on See all; the Edit menu switches it (migration 016).
- Photograph a book's cover (0.11.0): when no cover is found anywhere, the details gem says so and offers to photograph the cover, choose a photo, or find the book by its title.
- Me (0.11.0): a tap on a shelf opens it in place as a sideways row of its books, each open shelf stacked under the last; Favourites (your profile's three) replaces Top rated and is edited in the box.
- The demo (0.11.0) adds a chat-only circle, circle paintings, a shared quote and a list.
- Messages in People (0.10.0): an inbox of your circles and people, newest first, with unread dots and a badge on People; message anyone nearby from the Nearby now strip or New message; conversations look like Messages (runs of bubbles with tails, time lines, status under your newest message, long press to reply); Message and Block on a person and on the profile sheet. Direct messages go over the mesh only when phones are near, encrypted end to end (migration 014).
- Me is a profile page (0.10.0): your picture large in the middle, your name edited in place, Books / Finished this year / Reading now, a sideways shelf wheel of your piles and lists, and your reading (pages this year, average rating, reviews, top rated, busiest month). The settings moved behind the gear.
- Your own lists of books (0.10.0): Add to list… in the Edit menu, New list on Me's wheel; a list opens like See all, with Rename and Delete (migration 013).
- The cover pull (0.10.0): one sealed card in the book view opens a screen of up to five sealed edition posters, each with its year, pages and rarity, and a team poster coming soon. The chosen one flips open, then the cover can be admired with a sheen that follows the phone's tilt.
- The details gem in the book view (0.10.0): a down arrow while a book's details will download, are downloading, or failed (tap to try again).
- The Bloom page (0.10.0): the balance counts up on a drifting gradient, with What is Bloom?, How you earn it, What it opens and History.
- Onboarding (0.10.0): a seven-step flow that builds your first reader profile — name and `@handle`, look with suggestions and Shuffle, genres, formats/pace/languages, interests, up to three favourites, and live "Who sees what" visibility switches before Permissions and Done.
- Up to five reader profiles (`Personal` plus up to four more, migration 015): each with its own colour, `@handle`, reading details, past names and visibility switches. Switch profiles on Me, pick which profile each circle sees in Circle info → **Shown as**, and edit what each profile shows in **What others see**. Upgrading phones migrate their existing profile into `Personal`.
- Friends in person (0.10.0): add someone nearby for 1 day, 1 week, 1 month, 6 months or a custom number of days, exchange cards over direct signals, review friendships every six months, and renew lapsed friendships in person with hold-to-confirm. Profile sheets and Person screens show shared cards, interests in common and friend status.
- The logo at the top of Log, in place of a bar (0.9.8).
- Swiping the Reading now cover up again closes View more (0.9.8).
- Reading next (0.9.6): a fifth pile between Reading now and Want to read, with its own shelf, Move to… and See all.
- A circle opens as a group chat, as in Messages or WhatsApp (0.9.6): its books, the chosen book's title and the schedule, then a switch between the book's chat and the circle chat, then the conversation. The circle's name in the bar opens Circle info: members, the code, Invite, the leaderboard, details and Leave.
- Profiles (0.9.5): a picture (your initials, one of 12 symbols on one of the eight colours, or a photo that stays on this phone) and a one-line About, both on Me. Circles see your symbol and colour, never the photo.
- Bloom (0.9.5): the app's own points, shown on Me. 50 to start, earned by reading and everyday use (at most 40 a day for everyday use), and spent on cover unlocks: 20, or 40 for better odds. It stays on this phone and can't be bought, sent or traded. Unspent unlock tokens become Bloom (migration 012).
- Chat shows, beside each name, small covers of the circle's books that person reads, or their page in a book chat (0.9.5).
- A profile sheet from a name in Chat, Members or a meetup's check-in, with what they read in the circle (0.9.5).
- A circle's title page shows who is reading the book: "4 reading" (0.9.5).
- People: a tab of circle mates, people who messaged you, and phones seen nearby, kept on this phone, with filters, search and Forget; Settings can stop remembering phones nearby and clear them (migration 009).
- The demo fills People: circle mates, people who messaged you and phones seen nearby.
- Every pile on Log is a shelf like Reading now, always centred; tap a side book to bring it to the middle.
- The book view: a large cover to tilt and look at closer, an Edit menu beside the title with every choice for the book, Get details from Open Library (publisher, year, subjects, description; migration 008), and other covers turned over one at a time: a random dozen from all the book's editions, new ones each time.
- Hold a book on Log for its Edit menu.
- Details tiles under Reading now, with More.
- A short Log intro once a launch: the book you're reading fills the screen, then settles into its place on the shelf.
- Four piles in the library: Reading, Want to read, Finished and Didn't finish (migration 005).
- Log: a curved Reading-now shelf that ticks as it turns, the other piles with See all, and a yearly goal.
- Notes on a session: where you stopped, how it felt, a thought and a quote.
- Finishing a book asks for a rating in half stars and a review, then shows a summary card. Didn't finish asks why.
- Earlier reads on a book: each finish with its rating and review, each stop with its page and reason (migration 006).
- Edit a library book: title, author, pages, binding and cover.
- Find online: a book without an ISBN can be searched on Open Library by title and author.
- Internet lookups in Settings: ask each time, always allow, or never.
- Import a library from a Goodreads or StoryGraph CSV export.
- Your code opens in a sheet from a QR badge on your picture on Me.

### Changed
- On iPhone, **Search the web** for a word now opens the Safari app instead of a page inside Stoddle.
- The Log reading disc's rings are mirrored (user's request): swipe right and the numbers go right, with your thumb, and the page or minutes still go up. While the timer runs, its numbers travel left to right. The numbers in the middle are unchanged.
- Settings' icons are plain, in your theme's colour, with no square behind them (user's request).
- At launch, the logo screen keeps one look while it loads, then blends gently into your theme and light or dark choice as the app appears, with no jump partway through (user's request).
- The page dial and the minutes wheel are gone from Log reading (0.13.0): pages and minutes are typed on the number pad. A book without a page count asks for it on the Log reading page.
- No Log intro (0.11.1): the app opens with Reading now's covers already in place, once they have loaded.
- Reading now's painting (0.11.1) is sharp, not blurred, and reaches from the top of the screen to the line under Reading now, under a light wash so the text reads, fading softly into the page at its sides and foot.
- Me shelves (0.11.1): opening a shelf turns the wheel's fan into the row, its covers spreading into place, and everything under it slides down.
- Me on the dial shows the profile's emoji on its colour (0.11.1).
- Onboarding (0.11.1) no longer asks for favourite books: six steps. Favourites are set on Me.
- Log is more compact: a smaller logo, tighter sections and tiles (0.11.0).
- Open a cover (0.11.0): the posters never touch, their marks and numbers read on paper, and each shows publisher, language and ISBN too. The opened cover leans as the phone turns, sits on a wash of its own colours, and Use this cover and Keep current are round icon buttons.
- A title search with no match for that title and author searches the title alone; such results say to check the author (0.11.0).
- The details gem says when Internet lookups are off, instead of promising a download (0.11.0).
- The launch logo keeps turning slowly until the reading cover has drawn, for up to 8 s, so the cover is there when the reveal starts (0.10.0).
- Locked covers no longer fill the book view's carousel; one pull card stands for them (0.10.0).
- Circle chat uses the Messages-style bubbles and long-press Reply (0.10.0).
- Cover unlocks (0.9.7): three taps break a locked card open (each knocks it, cracks it and fills its gilt ring; the third bursts it in a gilt glow before the reveal's confetti), in place of the hold. The Better odds switch is gone; every unlock costs 20 Bloom.
- The book view's cover no longer tilts; the full-size cover does (0.9.7). Full size, it stands alone, with no dial or gems, and a soft glow of the cover's own colour behind it.
- Every circle book you read is on Log's Reading now (0.9.6): starting one you already have moves it there with its dates kept, and a circle book you logged in but that is missing from Log joins it at launch.
- Log (0.9.6): no bar at the top, so the page scrolls the full height of the screen; the bento moved into View more, which now fades and glides open; a circle's glow sits softly behind the middle cover instead of over the top of the screen, and shelves no longer clip their covers' shadows.
- Unlock tokens are replaced by Bloom; every cover you unlocked stays (0.9.5).
- Nearby sync runs on Offline Protocol's mesh SDK 0.34.0 (was 0.32.0), and React, React Navigation, Reanimated, Gesture Handler, Lottie and the date and document pickers are on their latest minor versions.
- Log and the book view: the title on one line, scrolling slowly when it is too long, the author under it, and a line showing how far through the book you are. The bento's Page tile is now Last read.
- Counts in shows each circle as a small round badge in its cloth; tap one to open the circle. A book read in a circle gives the top of the screen a faint glow of that circle's colour.
- Turning a shelf, the title and author fade out and the next book's fade in once it lands.
- Log reading: the start and end page are set on a turning dial, with a tick in the hand each page, firmer every ten and at the ends; minutes are on a scrolling wheel from 5 minutes to 24 hours (sessions can now be up to 24 hours long, not 10). Opening it no longer brings up the keyboard.
- View more, See all and the swipe hint are arrows now.
- The launch also waits for the intro's large cover (3 s at most), so the intro never starts on an empty cover.
- Log is shorter at the top: no Log reading or Edit buttons (swipe the cover down to log, hold it for Edit), the title and author on one line, and a gentle bend under Reading now, so Want to read already shows.
- Log: Reading now has wider covers, a firmer tick as a book reaches the middle, and a thin progress bar under the cover. Swipe the cover down to log reading, up for more. The title sits over a 2 × 2 bento of the page, published, started and circles; History and Earlier reads moved into View more.
- The launch waits until the books you're reading have drawn, so no cover loads in late.
- Circles: each circle's books sit on a straight shelf like Reading now, edge to edge, the band behind the top quarter of the covers, ticking as you turn it. Tapping the middle cover opens the circle on that book.
- The title under a shelf is bigger and keeps to two lines. Want to read, Finished and Didn't finish show only the title and author under it.
- The tabs default to Log, Circles, People and Me.
- A normal launch only fades the logo; the dial shows itself off once, after onboarding.
- Log's book actions sit in the Edit menu next to Log reading, not in a list of rows.
- Welcome's Get started no longer fades in.
- Literata is the only font. The font choice and the two other fonts are gone.
- The timer lives in Log reading; a pill on Log shows it while it runs.
- Log's stats sit under View more as two grids: This book and Your reading.
- The book view grows out of the cover you tapped, and goes back into it.
- Turning a shelf plays a firmer tap.
- "Show the dial on launch" is now "Intro animations", and covers the Log intro too.
- The book view: tapping the cover shows it on its own, as large as fits the screen, to admire; tap it, swipe down or go back to put it back. It replaces bringing the cover 1.35× closer.
- The dial floats: there is no strip behind it, every screen runs the full height and scrolls behind it, and the last line of each screen scrolls clear above it.

### Removed
- The unused animation library (`lottie-react-native`) and its two animation files: the cover unlock has drawn its own reveal since its redesign.

### Fixed
- **Big imports finish** (user's report): when Open Library asks for a pause, which happens when many books are looked up at once or several phones share one Wi-Fi, Get covers and page counts now waits and carries on, slowing down for the rest of the session, instead of failing every book after that point. If it still can't go on, it says how many books are left, and the next tap continues with those. Leaving the app pauses it instead of failing the books, and Shelf no longer looks up the same covers at the same time.
- On Log, View more no longer stretches or moves the circle's painting behind Reading now.
- A link into a tab you hadn't opened yet could leave you stuck with no way back until a restart: from a notification, a profile, or the book view's links to Bloom and Settings. Every such page now has its tab's first page under it. The book view's "Internet lookups are off" → Settings now opens Privacy & data, where the setting is. Edit book, opened from a book, now has a Back button.
- The dial's second ring works right after launch: picking another tab's gem opens that tab and then does it, instead of stopping on the tab.
- Reading now on iPhone (0.11.1): no dark hairline at the foot of a circle's painting (the feather runs just past the foot and is clipped).
- The book on Reading now no longer goes missing while the launch cover settles: it stayed nearly invisible (0.11.0).
- Opening a book no longer stalls or flashes: its cover colours were decoded in JS as it opened, and the cover and editions popped in as the flight landed (0.11.0).
- Cover shadows no longer flicker as a cover leans or flies (0.11.0).
- Android: the app no longer closes as soon as it opens. The Log tab icon's animation crashed Reanimated (0.9.8).
- The reading cover is no longer the last one to appear at launch: the Log intro starts as the launch layer starts to fade (0.9.8).
- The reading cover is drawn before the launch reveal, instead of arriving blank (0.9.6).
- Moving a book between piles keeps its earlier reads, its finish date, and its ratings.
- Tapping Finished by mistake never counts a book twice.
- The opened book's cover stays centred, and other editions load in behind it.
- On iPhone, the book's gems (+ Log reading, Edit, Move) show round the dial as soon as a book opens: the book view now opens inside the Log tab instead of over the whole screen, which hid the dial.

## [0.9.1]: 2026-11-18 (build 14)

### Added
- After the ISBN lookup, the book's cover is fetched and kept on the phone, shown in the library only.

### Fixed
- An iPhone on a network counted as offline for the ISBN lookup.
- New book ids crashed for lack of a random source on React Native.
- Round gems again, and a quick launch intro that stays in place.

## [0.9.0]: 2026-11-17 (build 13)

### Added
- A personal reading library on the phone, with books and sessions, and ISBN scanning. Open Library is asked only after you agree (migration 003).
- Circles: Home and Circle are merged into one tab. A circle can read several books, and admins add them.
- Dial gems: earned and kept, then shown and ordered from Me → Dial.

### Changed
- 0.8 circles are imported into the library, and the main book keeps its 0.8 collections.

## [0.8.0]: 2026-11-17 (build 12)

### Added
- The dial's launch intro.
- Name and Look and feel on Me: accent, font for every word, and switches for the dial intro and haptics, kept on the phone only.
- Add demo circles on Me.

## [0.7.1]: 2026-11-17 (build 11)

### Changed
- The nav dial replaces the tab bar: hold, turn and release, with haptics.

## [0.7.0]: 2026-11-17 (build 10)

### Added
- Each circle's QR code, and a Join a circle screen. Admins accept join requests.
- A dark sepia theme with a System, Light or Dark choice on Me.

### Changed
- Rooms are called circles.
- The app opens seamlessly from the launch screen in light and dark.

## [0.6.1]: 2026-11-17 (build 9)

### Added
- Animated tab icons and live tab badges.
- The app says when an invite has not reached the other phone.

## [0.6.0]: 2026-11-16 (build 8)

### Changed
- The old-book restyle of every screen (M4.5), with Literata and room bindings.

## [0.5.0]: 2026-11-16 (build 7)

### Added
- Meetups and check-in (M4).
- The new logo, icons and launch reveal.

## [0.4.0]: 2026-11-12 (build 6)

### Added
- Reading log, leaderboard and reading stats (M3).

## [0.3.1]: 2026-11-11 (build 5)

### Changed
- Rooms and chats are kept out of backups and device transfers.

## [0.3.0]: 2026-11-11 (build 4)

### Added
- Nearby mesh, rooms and chat (M0 to M2), with screens redesigned after Apple's guidelines.
