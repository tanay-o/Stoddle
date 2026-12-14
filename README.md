<p align="center">
  <img src="docs/readme/icon.png" width="132" alt="Stoddle's icon: three readers, brushed in black ink, sitting in a ring on cream paper">
</p>

<h1 align="center">Stoddle</h1>

<p align="center">
  <em>A reading log for you, and a book club for the people in the room.</em>
  <br>
  No account. No server. Your phones talk to each other.
</p>

<p align="center">
  <a href="#whats-inside">What's inside</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#what-leaves-your-phone">What leaves your phone</a> ·
  <a href="#build-it-yourself">Build it yourself</a>
</p>

---

Stoddle keeps track of what you read, and lets a few friends read the same book together. When you sit down at the same table, or on the same train, your phones catch each other up over Bluetooth and Wi-Fi. Nothing goes through a company's computer, because there isn't one.

**Where it is now:** version 1.0.0 isn't out yet. It goes to testers on TestFlight first, then to the App Store, and Google Play after that.

## What's inside

**📚 Your shelf.** Five shelves (Reading now, Reading next, Want to read, Finished, Didn't finish) plus lists of your own. Scan a barcode or search to add a book, or bring your library over from Goodreads or StoryGraph. Log your pages and minutes, or start the timer and just read. Ratings, reviews, quotes, new words, and stats that add up over the year.

**🪑 Circles.** Join a circle by scanning its QR code. Read one book or several together, or just chat. Each book has its own chat, with a spoiler guard so nobody learns the ending from someone further along. There's a friendly leaderboard inside the circle, meetups with RSVP and check-in, and a painting behind each circle for its mood.

**✉️ Friends and messages.** Message people nearby and keep in-person friendships, which you renew now and then. Lend a book to a friend and watch their progress, then get it back. Up to five reader profiles on one phone, each with its own look and its own choices about what it shows.

**🌸 Bloom.** Reading earns Bloom points, and you spend them opening sealed covers for other editions of your books.

**🧭 The dial.** One round button runs the app: hold it, turn, let go. The gems you earn sit on its ring, in the order you choose.

## How it works

There's no sign-up. The first time you open Stoddle, it makes a key that lives only on your phone. When members of a circle are near each other with the app open, their phones sync whatever's new:

```mermaid
flowchart LR
    A["📱 Asha · p. 140"] <-- "Bluetooth" --> B["📱 Ben · p. 98"]
    B <-- "same Wi-Fi" --> C["📱 Chidi · p. 212"]
    C <-- "Bluetooth" --> A
    S["☁️ a server"]:::gone

    classDef default fill:#EFE6D2,stroke:#1C1915,color:#1C1915
    classDef gone fill:none,stroke:#999,stroke-dasharray:4 4,color:#999
```

The dotted cloud isn't connected to anything. That's on purpose.

<details>
<summary><b>How do phones find each other?</b></summary>
<br>

Stoddle uses the [Offline Protocol mesh SDK](https://github.com/Offline-Protocol/offline-protocol-sdk). Phones look for each other over Bluetooth, over the Wi-Fi network they share, and over Wi-Fi Direct on Android. Each circle's messages are encrypted end to end for its members.

Sync happens when phones are nearby with the app open. If you post in a circle's chat at home, your friends get it the next time you're together. A message to someone who isn't around waits on your phone, marked "Sends when they're nearby".

</details>

<details>
<summary><b>Why no account?</b></summary>
<br>

An account means a server, and a server means someone else holds your reading. A book club already happens in a room with the people in it, so Stoddle stays there too. Your phone's key is your identity. It isn't linked to your name, email or phone number.

The trade-off is that a new phone doesn't sign in and get everything back. **Export your data** saves your reading to a file, and **Import a library** brings it back on the new phone. To get your circles back, rejoin them from a member's phone.

</details>

## What leaves your phone

Almost everything stays on your phone. Here is everything that doesn't:

| What | Who gets it | When |
| --- | --- | --- |
| Chat, pages and progress, meetups, quotes, covers, and the profile you chose for that circle | Members of that circle, nearby | When you're in range of each other |
| Messages, and the card you show | Friends and people you message, nearby | When they're in range |
| A lent book's details, the loan's state and its cover | The friend you lend it to | When you lend it |
| One profile's name, emoji and colour | Phones nearby that don't know you yet | Only with **Visible nearby** on (it starts off) |
| A book's ISBN, or its title and author, and Open Library's numbers for the book and its covers | [Open Library](https://openlibrary.org) | When you're online and **Internet lookups** isn't set to Never |
| A word you're looking up | Your browser | Only when you tap **Search the web** |
| Your own reading, as a file | Wherever you save it | Only when you tap **Export your data** |

Profile photos never leave your phone. There are no analytics, no ads, no crash reports and no push service, and Stoddle's data is kept out of iCloud and Google backups. The full policy is in [PRIVACY.md](PRIVACY.md).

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
- Stoddle's makers collect no data. See [PRIVACY.md](PRIVACY.md).
- The code is AGPL-3.0-or-later. See [LICENSE](LICENSE).
- The name "Stoddle" and the logo are reserved trademarks and aren't covered by the AGPL (its section 7(e)). Builds you distribute need their own name and icon. See [TRADEMARKS.md](TRADEMARKS.md).

<p align="center">
  <br>
  <em>Happy reading. Bring a friend.</em>
</p>
