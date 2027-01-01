# BlueBEEP web exhibit

Independent browser rebuild of the DOS text-mode interface of **BlueBEEP 1.00** (1993–1995) by Stefan Scheytt ("Onkel Dittmeyer").

This is a historical and educational exhibit. It draws an 80×25 VGA-style screen, recreates the original menu layout, and plays tones only through the local browser speakers. It does not place calls, talk to a modem, or connect to a telephone line.

No original Pascal source was reused. All credit for the original program belongs to Stefan Scheytt.

## Run

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then visit `http://127.0.0.1:8000`.

## Controls

- `S` Setup, `T` Tools, `E` Exhibit, `I` Info, `Q` Quit
- Arrow keys, Enter, Esc
- Right-click works like Esc
- Action Mode: keypad digits play local DTMF tones; Enter plays the current number locally

## Omitted from the original

The original program included functions meant for live telephone equipment, including scanning, payphone coin signaling, calling-card tools, modem control, and hardware line interfaces. Those functions are not part of this rebuild.

## Tests

```bash
npm test
```

## Font

The screen uses Px437 IBM VGA 8x16 from the Ultimate Oldschool PC Font Pack by VileR, licensed under CC BY-SA 4.0. See `fonts/LICENSE.txt`.

## License

This web rebuild is released under The Unlicense. See `LICENSE`.
