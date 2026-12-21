# Piano coach

A web page that asks for something to play, listens through the microphone and moves on once you've played it. It times each answer, so you can see which ones are slow. The page itself is in Portuguese, and notes are named by letter (A to G).

There are three levels:

1. **Encontrar a tecla.** It asks for a white key. You see the letter, or the note on a staff in treble or bass clef. With a letter, any octave counts. On a staff, only that exact key counts. A wrong key shows up in red, and it waits until you play the right one.
2. **Colocar a mão.** It names a finger and a hand, for example "dedo 3, mão direita", and shows a letter. You put that finger on that key. Then it asks for three more keys within the same five white keys, and after that a new position.
3. **Acordes.** It asks for C, G, Am or F and times each change from one chord to the next.

When you finish, the summary lists the slowest answers first.

It's a prototype:

- I've tried level 1 with letters on a real piano, and it works. The staff view and levels 2 and 3 are only tested on recorded piano samples so far.
- The microphone can't tell which finger or hand you used. In level 2 the page shows the finger after you play the note, so you can check yourself.
- Two keys at once can pass as one of them.
- It needs a quiet room, no backing track and no sustain pedal.
- If the microphone is muted, the page sends you back to the start screen with a message.

## Run it

You need Node and Python 3. There's nothing to install.

```sh
npm start
```

Open `http://localhost:8123`. To use it on a phone, serve it over HTTPS: browsers only open the microphone on HTTPS or localhost.

## Test it

```sh
npm test
```

## Files

- `detector.js`: turns a spectrum into a note or a chord name
- `noise-gate.js`: sets the noise gate and spots a muted microphone
- `levels.js`: picks the next prompt for each level
- `drill.js`: counts the frames that make a hit, times the answers, builds the summary
- `report.js`: writes the summary text
- `staff.js`: draws the staff, the clef and the note as SVG
- `mic-source.js`: reads the microphone. A MIDI version would replace this file
- `index.html`: the page

## Credits

The treble and bass clefs in `staff.js` are outlines of U+1D11E and U+1D122 from Noto Music, copied as SVG paths. Noto Music is licensed under the SIL Open Font License 1.1: https://openfontlicense.org
