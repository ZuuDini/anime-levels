# Anime Levels

A Chrome extension that turns your MyAnimeList into a character sheet: XP, levels, skills by genre, and badges.

> **Early version.** Tested against a fake MyAnimeList, not yet on a live account.

It doesn't track episodes itself. [MAL-Sync](https://github.com/MALSync/MALSync) already updates MyAnimeList while you watch on sites like Crunchyroll and Hulu. This extension reads the list and builds on top.

```
Crunchyroll, Hulu  ->  MAL-Sync  ->  MyAnimeList  ->  Anime Levels
```

## What it does

- **Levels:** 10 XP per normal-length episode, more for movies, 50 for finishing a show.
- **Skills:** each show's XP is split between skills by genre. Mecha and sci-fi raise Tech, drama raises Heart.
- **Badges:** for example *Mecha Convert* (finish 3 mecha shows) and *Second Chance* (finish a show you had dropped).
- **Catch-up:** tick old shows by year, review the exact changes, then save them to MyAnimeList.

All numbers, skills and badge rules are in `config/rules.json`.

## Set up

1. `npm install`, then `npm run build`
2. In Chrome, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick the `dist` folder.
3. The setup page opens. Follow its steps to create a free MyAnimeList client ID and sign in.

`npm test` runs the tests. `npm run dev` opens the screens with sample data at `localhost:5210/page.html`.

## How it works

- **XP is calculated, never stored.** Every refresh works it out again from the whole list. Nothing can be counted twice, and fixing a mistake on your list fixes your level.
- **Some things need two looks.** One copy of a list can't show that you watched 12 episodes in a day, so the extension compares each refresh with the last one. Jumps too big to have been watched in that time are ignored.
- **Writes are careful.** Before each change it re-reads the show. It never lowers progress, sends a score or deletes anything. The first try is limited to one show.
- **Small permissions.** It can reach MyAnimeList and AniList only, not the sites you watch on. Your sign-in stays in your browser.

## Limits

- Episodes watched on a phone or TV count only once they are on your MyAnimeList.
- Rewatches earn no extra XP.
- Editing your list by hand in small steps can count toward the one-day badge.

Anime tags and covers come from [AniList](https://anilist.co). Not affiliated with MyAnimeList, AniList or MAL-Sync.
