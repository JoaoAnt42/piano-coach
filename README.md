# Piano coach

A web page that asks for a chord, listens through the microphone and moves on once you've played it. It times every change, so you can see which ones are slow. The page itself is in Portuguese.

It's a prototype:

- It only asks for C, G, Am and F.
- I've only tested the detection on recorded piano samples so far.
- It sometimes accepts two notes as the full chord (C+G, for example).
- It needs a quiet room, no backing track and no sustain pedal.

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

- `detector.js`: turns a spectrum into a chord name
- `drill.js`: picks the next chord, times the changes, builds the summary
- `mic-source.js`: reads the microphone. A MIDI version would replace this file
