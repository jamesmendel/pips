# Trying it on a real phone

The automated tests use Safari's and Chrome's engines on a computer. These are
the things only a phone can show.

## Getting it onto the phone

The camera needs HTTPS.

- **The published version:** open https://jamesmendel.com/pips/.
- **Changes not published yet:** run `npm run phone` and open `https://<this computer's address>:4443`
  on the same Wi-Fi. The phone warns about the certificate, and offline use won't work.
- **Android, by USB:** run `npm run build && npm run preview`, open
  `chrome://inspect/#devices` in Chrome on the computer, forward port 4173, and
  open `http://localhost:4173` on the phone. No hosting needed.

## Check, on both an iPhone and an Android phone if possible

- [ ] The camera permission prompt appears, and the rear camera opens.
- [ ] Refusing permission shows a message, and Choose photo still works.
- [ ] Scan 5 tiles from straight above. Are the outlines on the tiles, and the numbers right?
- [ ] Scan 15 tiles. Note how long "Counting pips" shows. The target is under 2 seconds; the first scan also loads the reader.
- [ ] Take a photo with the phone sideways, then one from the photo library.
- [ ] Choose a full-resolution library photo (24 or 48 megapixels if your phone takes them). The page should not reload itself.
- [ ] Try your usual evening light, and one photo with a glare spot.
- [ ] Switch to another app during Scan and return. The camera should restart.
- [ ] Lock the phone in the middle of a round, then resume the game.
- [ ] Add it to the home screen, open it from there, and scan in airplane mode.
- [ ] Play a full round. Is correcting a scan quicker than counting by hand?

On iPhone, use the home screen icon for a real game. Safari may delete a
site's data after about a week without visits, and the home screen app keeps
its own game, separate from the one in the Safari tab.

Keep any photo that was read wrongly and add it to `photos/tuning`.
