# Piano coach

A web page that asks for something to play, listens through the microphone and moves on once you've played it. It times each answer, so you can see which ones are slow. The page itself is in Portuguese, and notes are named by letter (A to G).

A session lasts 2 minutes. The time left shows on the play screen. You can stop earlier with Terminar.

There are five levels. The numbers in between are for levels I haven't built yet:

1. **Encontrar a tecla.** It asks for a white key. You see the letter, or the note on a staff in treble or bass clef. With a letter, any octave counts. On a staff, only that exact key counts. A wrong key shows up in red, and it waits until you play the right one. This level remembers your answers (see History below).
2. **Colocar a mão.** It names a finger and a hand, for example "dedo 3, mão direita", and shows a letter. You put that finger on that key. Then it asks for three more keys within the same five white keys, and after that a new position.
3. **Riffs de músicas.** You pick Seven Nation Army, Smoke on the Water or Hino da Alegria. It shows the riff's letters and asks for them one at a time, in order, and starts again after the last one. All the notes are white keys, any octave counts, and Smoke on the Water starts on B. Only the order counts, not the rhythm. When the same note comes twice in a row, you have to press the key again: holding it doesn't pass the second one. A wrong key shows up in red, and the prompt waits until you play the right one.
4. **Uma tecla em cada mão.** It shows two letters, one for each hand, and moves on when both keys sound together. The left hand plays from C3 to B3 and the right hand from C4 (middle C) to B4. A wrong key shows up in red with its side. When two keys are one or more octaves apart, or an octave and a fifth, the microphone only hears the lower one. The level never asks for those pairs. If you play one anyway, nothing shows in red and the letters just stay.

**Level 10, Acordes.** It asks for C, G, Am or F and times each change from one chord to the next.

When the session ends, the summary lists the slowest answers first. For level 1 it also compares each key with your earlier sessions.

It's a prototype:

- I've tried level 1 with letters and level 2 on a real piano, and they work. The staff view, the riffs, two keys at once and the chords are only tested on recorded piano samples so far.
- In level 3, notes shorter than about 0.4 s each can be missed. The B below C2 isn't heard, so Seven Nation Army needs to be played from E3 up if you want its last note heard.
- The microphone can't tell which finger or hand you used. In level 2 the page shows the finger after you play the note, so you can check yourself.
- In levels 1, 2 and 3, two keys at once can pass as one of them.
- It needs a quiet room, no backing track and no sustain pedal.
- If the microphone is muted, the page sends you back to the start screen with a message.

## History

Only level 1 saves anything. Each answer goes into a SQLite database: the key, the view, the time you took and the wrong keys it heard. The next session asks more often for the keys you're slow on or get wrong, and still asks for the others. "Toquei e não apanhou" is saved but doesn't count against a key.

The database is `~/.local/share/piano-coach/history.db`. Set `XDG_DATA_HOME` or `PIANO_COACH_DB` to put it somewhere else. It's outside the repo, and I don't back it up. The PC and a phone behind the same server share it.

To delete it, stop the server and remove the file:

```sh
rm ~/.local/share/piano-coach/history.db
```

If the database can't be opened or saved, the page still works. The summary says what it couldn't read or save.

## Run it

You need Node 22.13 or later. There's nothing to install.

```sh
npm start
```

This starts a small server that serves the page and keeps the history. Open `http://localhost:8123`. To use it on a phone, serve it over HTTPS: browsers only open the microphone on HTTPS or localhost.

## Test it

```sh
npm test
```

## Files

- `detector.js`: turns a spectrum into the name of a note, two notes or a chord
- `noise-floor.js`: measures the room's noise at each frequency and spots a muted microphone
- `levels.js`: picks the next prompt for each level, and in level 1 favours the weak keys
- `attack.js`: spots a key being pressed again, so a held key doesn't pass a repeated note
- `drill.js`: counts the frames that make a hit, times the answers, runs the 2-minute clock, builds the summary
- `report.js`: writes the summary text
- `history.js`: the SQLite database of level 1 answers
- `server.js`: serves the page and the two history requests
- `recorder.js`: sends each level 1 answer to the server and counts the ones that failed
- `api.js`: the page's two requests to the server, with their time limits
- `progress.js`: reads the history and turns it into odds for each key
- `staff.js`: draws the staff, the clef and the note as SVG
- `mic-source.js`: reads the microphone. A MIDI version would replace this file
- `index.html`: the page

## Credits

The treble and bass clefs in `staff.js` are outlines of U+1D11E and U+1D122 from Noto Music, copied as SVG paths. Noto Music is licensed under the SIL Open Font License 1.1: https://openfontlicense.org
