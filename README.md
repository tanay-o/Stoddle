<p align="center">
  <img src="docs/readme/icon.png" width="132" alt="Stoddle's icon: three readers, brushed in black ink, sitting in a ring on cream paper">
</p>

<h1 align="center">Stoddle</h1>

<p align="center">
  <em>Read near the people you read with.</em>
  <br>
  No account. No server of ours. Your phones talk to each other.
</p>

<p align="center">
  <a href="#whats-inside">What's inside</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#what-leaves-your-phone">What leaves your phone</a> ·
  <a href="#build-it-yourself">Build it yourself</a>
</p>

---

Stoddle is a reading log for you, and a book club for the people in the room. Keep track of what you read, and read the same book with a few friends. When you're at the same table, or on the same train, your phones catch each other up over Bluetooth and Wi-Fi. There's no company computer in between.

**Where it is now:** Stoddle is in beta on TestFlight. The App Store comes next, then Google Play.

## What's inside

**📚 Your shelf.** Reading now, Reading next, Want to read, Finished and Didn't finish, plus lists of your own. Scan a barcode or search to add a book, or bring your books from Goodreads or StoryGraph. Note your pages and minutes, or start the timer and just read. Keep ratings, reviews, quotes and new words, and see how your year adds up.

**🪑 Circles.** Join one by scanning its QR code. Read a book together, or several, or just talk. Each book has its own chat, with a spoiler guard so nobody learns the ending from someone further along. Plan meetups, see who's coming, and check in when you're there. There's a leaderboard if you like one, and a painting behind each circle.

**✉️ Friends and messages.** Write to people nearby. Add friends when you meet, and renew the friendship now and then. Lend a friend a book, see how they're getting on, and get it back. You can have up to five profiles on one phone, each with its own look and its own choices about what it shows.

**🌸 Bloom.** Reading earns Bloom. Spend it to open new covers, from other editions of your books.

**🧭 The dial.** One round button takes you everywhere: hold it, turn, let go. The gems you earn sit on its ring, in the order you choose.

## How it works

There's no sign-up. The first time you open Stoddle, it makes a key that lives only on your phone. When people in a circle are near each other with the app open, their phones pass on whatever's new.

<details>
<summary><b>How do phones find each other?</b></summary>
<br>

Stoddle uses the [Offline Protocol mesh SDK](https://github.com/Offline-Protocol/offline-protocol-sdk). Phones look for each other over Bluetooth, over the Wi-Fi network they share, and over Wi-Fi Direct on Android. Each circle's messages are encrypted end to end for its members.

Circles sync when phones are near each other and you've tapped Start sync. It never starts by itself. If you write in a circle's chat at home, your friends get it the next time you're together. A message to someone who isn't around waits on your phone, marked "Goes when they're nearby".

</details>

<details>
<summary><b>Why no account?</b></summary>
<br>

An account needs a server, and then someone else holds your reading. A book club already happens in a room with the people in it, so Stoddle stays there too. Your phone's key is how others know it's you. It isn't linked to your name, email or phone number.

The catch is that you can't sign in on a new phone and find everything there. **Export your data** saves your reading to a file, and **Import your books** brings it back on the new phone. To get your circles back, rejoin them from a member's phone.

</details>

## What leaves your phone

Your reading stays on your phone until you share it. Here is everything that can leave, and when:

| What | Who gets it | When |
| --- | --- | --- |
| Chat, pages and progress, meetups, quotes, covers, and the profile you chose for that circle | Members of that circle, nearby | When you're in range of each other |
| Messages, and the card you show | Friends and people you message, nearby | When they're in range |
| A lent book's details, the loan's state and its cover | The friend you lend it to | When you lend it |
| One profile's name, emoji or letters, and colour | Phones nearby that don't know you yet | Only while **Let people nearby find me** is on. Off, the phone isn't announced at all |
| A book's ISBN, or its title and author, the words you search for, and Open Library's numbers for the book and its covers | [Open Library](https://openlibrary.org) | When you're online and **Internet lookups** isn't set to Never |
| A word you're looking up | Your browser | Only when you tap **Search the web** |
| Your own reading, as a file | Wherever you save it | Only when you tap **Export your data** |

There are no ads, no analytics and no push service. If Stoddle crashes, it asks whether you'd like to email a report, and shows you all of it first. Your reading stays out of iCloud and Google backups. The full policy is in [PRIVACY.md](PRIVACY.md).

## Build it yourself

<details>
<summary><b>Requirements and steps</b></summary>
<br>

Requirements:

- Node.js 24 (React Native 0.88 supports `^22.13.0 || ^24.3.0 || >=26.0.0`, not Node 25)
- Xcode and CocoaPods, for iOS
- Android SDK platform 37.0, build-tools 37.0.0, NDK 27.1.12297006 and Java 17, for Android
- Physical phones to test anything over Bluetooth

Steps:

```bash
npm install
cd ios && pod install && cd ..
npm run ios       # or: npm run android
```

For Android, set `ANDROID_HOME` to your SDK folder. For iOS on a phone, choose your signing team in Xcode first.

Checks: `npm run typecheck`, `npm run lint`, `npm test`.

</details>

<details>
<summary><b>Where the design and history live</b></summary>
<br>

- [`docs/SPEC.md`](docs/SPEC.md): what Stoddle is and how it's built
- [`docs/DESIGN.md`](docs/DESIGN.md): how it looks
- [`docs/DEVIATIONS.md`](docs/DEVIATIONS.md): where the build differs from the spec, and why
- [`CHANGELOG.md`](CHANGELOG.md): every version
- Each folder under `src/` has a README of its own

</details>

## Help, privacy and licence

- Something not working? See [SUPPORT.md](SUPPORT.md), or [open an issue](https://github.com/tanay-o/Stoddle/issues).
- Nobody collects your reading. See [PRIVACY.md](PRIVACY.md).
- The code is AGPL-3.0-or-later. See [LICENSE](LICENSE).
- Offline Protocol grants an additional permission under AGPL section 7 that lets Stoddle ship through Apple's App Store and TestFlight. See [LICENSE-EXCEPTION](LICENSE-EXCEPTION).
- The name "Stoddle" and the logo are reserved trademarks and aren't covered by the AGPL (its section 7(e)). Builds you distribute need their own name and icon. See [TRADEMARKS.md](TRADEMARKS.md).

<p align="center">
  <br>
  <em>Happy reading. Bring a friend.</em>
</p>
