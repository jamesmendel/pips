# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The scorekeeper at a Mexican Train game: one person, on one phone, scoring for
everyone at the table. That is James, and friends and family who get the link and
run their own games, so it has to make sense without James there to explain it.

Their job comes at the end of each round: turn every player's leftover tiles into
a score, agree it with the table, and get on with the next round.

Strangers with other domino sets are not who it is designed for.

## Product Purpose

Pips! keeps score for Mexican Train. The scorekeeper photographs each player's
leftover tiles, the app counts the pips and shows what it saw, and the total is
added once it has been checked.

It succeeds when people trust the totals, and when scanning and checking a hand
is quicker than counting it by hand.

## Positioning

It counts real dominoes from a photo, entirely on the phone, and says which tiles
it is unsure about before anything reaches the score.

## Operating Context

- Used at the table between rounds, often in the evening and in dim or warm light.
- All of a player's tiles are turned face up and photographed from straight above,
  on a surface that isn't white. It scans hands, never the game board.
- 13 rounds, from the double 12 to the double blank. Lowest total wins. 2 to 8 players.
- Play is casual: people leave, miss rounds and come back.
- Runs in iPhone and Android browsers and can be added to the home screen. Desktop is optional.

## Capabilities and Constraints

**What it does**
- Scan with the live camera or a chosen photo, or type a score.
- Mark doubtful tiles with the reason, and step through them to accept or correct.
- Add or remove tiles, and warn about a tile that is already in another hand.
- Change any earlier score. Resume a game after closing the page.
- Count the double blank as 0 or 50 points, chosen at the start.
- Score a missed round as the average of the players who played it.

**Fixed limits**
- No server-side code. Photos never leave the phone. No analytics, web fonts or
  requests to other sites.
- Works offline after the first visit, a download of about 4 MB.
- One game at a time, stored in that phone's browser. Later versions must still
  open saved games.
- The camera needs HTTPS.
- The tile reader must stay easy to replace: screens only use `src/reader/types.ts`.
- Published at `/pips/`, so it must run from a subfolder.

**Words**
- *Empty hand*: played every tile, scores 0. *Sitting out*: missed the round.
  Never "went out", which was read as leaving the game.
- *Marked* tiles are the ones the reader is unsure of. *Pips* are the dots.
  The *engine* is the double that starts a round.

**Undecided**
- Friends' domino sets. The reader is tuned only to James's coloured double-12 set
  (pip colours, layouts and proportions). Whether to support others is open.
- Whether the image-processing reader stays or is replaced by a trained one. That
  waits on results from real photos.

## Brand Commitments

- The name is **Pips!**, with the exclamation mark.

## Evidence on Hand

- Automated tests in Chrome's and Safari's engines, and accuracy results on
  computer-drawn tiles only.
- No measured accuracy or speed on real tiles or real phones yet, so don't claim any.
- No testimonials, user numbers or reviews.
- `reference/train_set.jpg` is the domino maker's product photo. It is private
  reference material and must not be published or shown in the app.

## Product Principles

1. **Trustworthy totals come first.** When speed and certainty conflict, choose
   certainty, even at the cost of a tap or two.
2. **Show doubt plainly.** A wrong number that looks certain is the worst failure.
   Say which tile is doubtful and why.
3. **There is always another way.** If the camera, the light or the reader lets
   someone down, they can still correct, add or type.
4. **No explaining needed.** A friend opening the link mid-party should be able to
   score a round without help.
5. **Allow for casual play.** People come and go. Handle it fairly, without a rulebook.

## Accessibility & Inclusion

- Dim rooms are a known need: the screen must be comfortable in evening light, and
  people need help getting a usable photo there.
- Otherwise WCAG 2.2 AA. No other specific needs were named.
