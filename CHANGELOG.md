# Changelog

Changes to the Kavita extension, newest first.

## Unreleased

- **Status and rating icons**, as in the MangaDex extension: "Show Status Icons" and "Show Rating Icons" (Search & Lists) add them to the titles in Discover and search. Both are off by default.

## 1.3.1

- Fix: "Couldn't Load Chapters" when opening a series, since 1.3.0.

## 1.3.0

- **Faster loading**: up to 20 requests per second to Kavita instead of 15 every 10 seconds. Opening several series in a row no longer waits up to 10 seconds.
- **Mark as read up to a chapter**: in the progress form of a series, to carry over what was read elsewhere. The chapters after it are left as they are.
- Fix: the chapters without a volume were listed before the volumes. They now follow them, or are placed by their number.
- **Webtoons** scroll vertically by default: the series with a "Webtoon" or "Long Strip" tag, the ones read in the Webtoon mode in Kavita, and the ones whose pages are long strips. You can still change it for a series in Paperback.
- **Title page**: the related series and the staff are shown under the description. Tapping a person searches for their other series, and the search form has a field for the name of an author or an artist.
- **Books and light novels**: their libraries are now shown, and the EPUB files open in the text reader of Paperback. The Kavita account needs the "Download" role for that. PDF files are still shown as images.

## 1.2.0

- Fix: the new chapters of a series that still had unread ones were never found. "Skip by Unread Chapters" (Updates) was on by default; it is now off, unless you chose a value yourself.
- Fix: Paperback was told that the next chapter to read was already read. It now gets the last chapter read to the end, or nothing for a series not started.
- Fix: the chapters without a language in Kavita were all shown as English. They now take the language of their series, else the new "Default Chapter Language" setting (Search & Lists).
- Built with the Paperback tools alpha.95 instead of alpha.64: a recent Paperback 0.9 is needed.
- **Search filters** are now a form, with Submit and Cancel. The library, the status and the read state are chosen by a tap, the genres, people and tags are included or excluded in a list.
- **Collections**: a change that Kavita refuses is reported to Paperback, and the others are still applied. A series moved from a collection to another is only removed from the first one once it was added to the second.

## 1.1.0

- Fix: the status chosen in the progress form was never sent, because the form had no Submit button. It now has Submit and Cancel, a series with a chapter started but not finished is "In progress", and submitting without a change sends nothing.
- Fix: a chapter read whose page count is missing no longer resets its progress in Kavita. The page count is asked from the server.
- **Age ratings**: the series rated 15+ or more in Kavita are given to Paperback as mature, and the 18+ ones as adult, in the lists and on the series page. Paperback may then hide them, depending on its content settings. "Use Kavita Age Ratings" (Search & Lists) turns this off.
- Fix: a title search combined with filters returned the results of only one of them when the other found nothing, and could show almost empty pages.
- Fix: the Tag Sections group of Discover was always empty. It lists the genres and tags, and is now called Genres & Tags.
- Fix: the specials of a series all had the number 1. They are now numbered.
- Fix: a space around the API key made every request fail although Test Connection succeeded.
- Faster search filters, searches, series pages and home page: the requests that do not depend on each other are sent together, and the libraries are asked once.
- Light novel libraries are left out, like the book ones: Paperback cannot display them.
- The server URL can be typed without `http://` or `https://`.

## 1.0.4

- Fix: the covers of the home page and of the search results did not show (except On Deck). Paperback does not show the images of the carousel items that have no content rating, and the extension never gave one. Every item now carries one ("everyone": Kavita's lists do not give the age rating of a series, so a library with adult content is also shown as everyone in the lists).
- Cover addresses end with a harmless `&ext=.png` parameter (Kavita returns the identical image).

## 1.0.3

- Fix: the covers of the home page (and of the other lists) did not show, except for a section with a single series. Paperback's rate limiter counted every Kavita cover as an API call (it only recognises images whose address ends with `.png`, `.jpg`...), so the covers waited in a queue. Covers and chapter pages are no longer counted.
- Fix: every request started its own sign-in when it had no token, and an image could fail because of a sign-in it did not need. Concurrent requests now share one sign-in, and images skip it.

## 1.0.2

- Fix: scrolling a list or a search failed with `metadata.collectedIds: Expected value of type JSONValue, found undefined` (introduced by 1.0.1). The metadata of a page now only holds the page number.

## 1.0.1

- Fix: the lists of a library, On Deck and Latest Updates stopped at one page (20 titles by default). They now keep loading while you scroll, like the other sections.
- Fix: a title search could never show more than 15 series (a limit of Kavita's search). It now finds every series whose name contains the text, in the sort you chose.
- The search by people, genre or tag reads up to 1000 series instead of one page.

## 1.0.0

First stable version. It gathers everything from the alpha releases below, plus:

- **Settings** are split by theme (Server, Home, Search & Lists, Updates) with a Reset Settings button that keeps the server and the API key. The API key is hidden.
- Changing a Home setting reloads Discover by itself, and the order of the Discover groups can be changed.
- **Update settings**: optimized updates on/off, skip by unread chapters, new chapters or publication status.
- A request that hits an expired sign-in is sent once more instead of failing, and failed progress writes are reported.
- Test Connection recommends Kavita 0.8 or newer when the server is older.
- The page size is set with a stepper.
- Documentation: this changelog and an updated README.

## 1.0.0-alpha.19

- The update check stores the "last chapter added" of each series and asks Kavita about up to 100 series per request. Only series with a new chapter are left to Paperback (before, one request per series and nothing was ever seen as unchanged).

## 1.0.0-alpha.18

- Your Kavita **collections** appear in the Paperback library next to Want to Read (list, add, remove).
- Kavita **smart filters** (series) appear as carousels in Discover, with a toggle in the settings.
- Fix: Recently Added always asked for page 1.

## 1.0.0-alpha.17

- **Want to Read** is a library collection.
- **Sorting**: name, recently updated, recently added, release year, rating, random.
- New search filters: library, publication status, read state. An empty search browses the library.
- Fix: library sections showed only part of a library (a page of all series filtered afterwards).
- Settings: choose which Discover sections are shown.

## 1.0.0-alpha.16

- **Test Connection** button in the server settings.
- Fix: genre, tag and people search answered an error (Kavita expects ids, not titles); exclusions now work with every include/exclude operator.
- Alternative titles are no longer repeated; year, language, publisher, translators and characters are added to the synopsis.
- Chapters are cached for a few seconds.
- The page size is validated (1-200, 20 by default).

## 1.0.0-alpha.15

- Fix: reading progress was never synced (wrong URL), read chapters were detected the wrong way round, and the progress sent to Kavita had the wrong ids.
- Requests that Kavita refuses now report an error instead of being parsed as data.
- The cached sign-in is dropped when the server URL or the API key changes.
