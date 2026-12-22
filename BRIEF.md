# Smart mirror film: build brief for Claude Code

A 3D animation of about 1 minute 45 seconds, made entirely in code. A person in a living room has a morning conversation with a smart mirror: meetings, schedule, health, weather, an email reply and how it works. Touching the mirror opens a new view on a black background that shows what is inside. All names and numbers on screen are made up for the film.

## Start here

1. Install Node.js (LTS version) and Claude Code on your laptop.
2. Make an empty folder called `smart-mirror-film` and open a terminal in it.
3. Copy this whole doc into a file there called `BRIEF.md`.
4. Run `claude`, then paste the first prompt below.

```
Read BRIEF.md. We are building the film it describes with Three.js and Vite. Start with step 1 only: set up the project and build the living room with good lighting and a slow camera move. Run it, check the browser console for errors, then stop and show me before step 2.
```

## Storyboard

| Time | What happens | Camera |
| --- | --- | --- |
| 0:00 to 0:10 | Morning light in the living room | Slow glide past sofa, table and flowers |
| 0:10 to 0:17 | The person walks in and the mirror wakes and greets them | Moves behind their shoulder |
| 0:17 to 0:45 | Meetings, schedule, health and weather, one card at a time | Close on the mirror and the person in turn |
| 0:45 to 1:05 | An email appears, the mirror drafts a reply and sends it | Close on the draft text |
| 1:05 to 1:12 | The person asks how it works and touches the glass | Side view of the hand |
| 1:12 to 1:35 | New black view: the mirror opens into labelled parts | Slow orbit on black |
| 1:35 to 1:45 | Back to the room, goodbye, the person walks out | Pull back to the whole room |

## Script

### Morning briefing

| Speaker | Line |
| --- | --- |
| Person | Good morning. |
| Mirror | Good morning, Chiku. Ready for your day? |
| Person | What meetings do I have today? |
| Mirror | Two. A team call at 10, and a client demo at 3. |
| Person | And the rest of my schedule? |
| Mirror | Gym at 6, then dinner with your family at 8. |
| Person | How is my health looking? |
| Mirror | You slept seven hours and walked 6,200 steps yesterday. Drink some water. |
| Person | What's the weather like? |
| Mirror | Sunny and 29 degrees. Light clothes will be fine. |

### Email

| Speaker | Line |
| --- | --- |
| Mirror | One email needs you. Anil asks to move your demo to 4. |
| Person | Reply that 4 works for me. |
| Mirror | Here is the draft: Hi Anil, 4 PM works. See you then. |
| Person | Send it. |
| Mirror | Sent. I also moved the demo to 4 on your calendar. |

### How it works

| Speaker | Line |
| --- | --- |
| Person | How do you do all this? |
| Mirror | I listen to you, an AI works out what you need, and I show it here. |
| Person | Can I see what's inside you? |
| Mirror | Of course. Touch the glass. |

### Inside view (mirror narrates on the black screen)

| Part on screen | Line |
| --- | --- |
| Glass | This is two-way glass. It reflects you and lets my screen shine through. |
| Screen | Behind it, a screen shows your day. |
| Camera and microphone | These let me see and hear you. |
| Small computer | This computer runs my program. |
| AI | The AI reads your calendar, mail and health data, then answers. |
| Frame and speaker | The wooden frame holds it together, and this speaker is my voice. |

### Goodbye

| Speaker | Line |
| --- | --- |
| Person | That's brilliant. I have a demo to win. |
| Mirror | Good luck, Chiku. See you tonight. |

## The scene

- **Room:** wooden floor, rug, sofa, coffee table, flower vase, floor lamp, window with warm morning sun, plants, a wall for the mirror.
- **Realism:** soft shadows, filmic tone mapping, environment lighting, a gentle glow on lights and the mirror text, rounded edges on furniture.
- **Person:** an ordinary young adult in casual clothes. Start with a simple built-in figure. Later, swap in a free rigged character with walk, idle and touch animations (Mixamo has these).
- **Mirror:** tall, thin wooden frame. It reflects the room, and bright text shows on top.
- **Textures:** only free, openly licensed ones, such as those on Poly Haven.

## Inside view

Touching the glass opens a new full screen with a plain black background. The living room is not visible there. The parts float apart, each with a label and one line on what it does, and a close button returns to the room.

| Part | Label | Order from front |
| --- | --- | --- |
| Two-way mirror glass | Reflects, and lets the screen shine through | 1 |
| Screen | Shows your day | 2 |
| Camera and microphone | See and hear you | 3 |
| Raspberry Pi 4 | Runs the program | 4 |
| Speaker | Talks back | 5 |
| Wooden frame | Holds it all | 6 |

A glowing trail runs from the camera and microphone to the computer, out to an AI node, and back to the screen and speaker. Each part lights up as the mirror names it.

## Voices

- Use two clearly different voices: a natural one for the person and a calm one for the mirror.
- While building, use the browser's built-in speech as a stand-in.
- For the final film, make each line as an MP3 in ElevenLabs and put the files in `public/voice/`.
- Show subtitles for every line.
- Add soft background music that you have the right to use, plus a chime on wake and a tap sound on touch.

## How the code should be laid out

```
smart-mirror-film/
  index.html
  src/
    main.js scene, renderer, loop
    room.js furniture and lights
    person.js character and animations
    mirror.js reflection and on-screen text
    explode.js parts, labels, light trails
    timeline.js what happens at each second
    audio.js voices, music, subtitles
  public/
    voice/
    models/
    textures/
```

One rule matters most: everything on screen should depend on a single time value from `timeline.js`. That lets you pause, replay, and export the film frame by frame.

## Build steps

Give Claude Code one step at a time and check each in the browser before the next.

| Step | Ask for | Done when |
| --- | --- | --- |
| 1 | Project setup, room and lighting, camera glide | The room looks warm and runs smoothly |
| 2 | Mirror with reflection and the dashboard text | Text is sharp and the room reflects |
| 3 | Person who walks in, stands and touches | No sliding feet, hand reaches the glass |
| 4 | Black inside view, labels, light trails, tap to open | A tap opens the black view and a button closes it |
| 5 | Timeline, camera moves, voices, subtitles | The whole film plays with sound |
| 6 | Polish and video export | You have an MP4 at 1080p |

For step 6, ask Claude Code to render the frames one by one in a headless browser and join them with the sound using ffmpeg. That gives a smooth video even on a slow laptop.

## Checks before you share it

- It plays from start to end with no console errors.
- Voices, subtitles and actions line up.
- Every part label is readable on a phone screen.
- You have the right to use every model, texture and sound, with credits where needed.
