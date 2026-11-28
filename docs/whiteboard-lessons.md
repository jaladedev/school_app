# Whiteboard Lessons: First Term

Animated lessons, one per subject per week, from the NERDC scheme of work.

| Class     | Weeks | Lessons |
| --------- | ----- | ------- |
| Primary 1 | 1–10  | 90      |
| Primary 2 | 1–10  | 90      |
| Primary 3 | 1–10  | 90      |
| Primary 4 | 1–10  | 90      |
| Primary 5 | 1–10  | 90      |
| Primary 6 | 1–10  | 90      |

Each week has 9 subjects: English, Mathematics, Yoruba, Basic Science, PHE, CRS, Nigerian History, Social and Citizenship Studies, and Cultural and Creative Arts. Basic Digital Literacy, Pre-Vocational Studies and French are not covered yet.
They are static files in `public/`, so Next.js serves them as-is.

## Use

Open `/index.html` (for example `https://<your-domain>/index.html`), then pick a lesson.
Each lesson has Play/Pause, Back/Next, scene progress bars and a "Read aloud" switch
(uses the device's built-in voice; Yoruba phrases are shown on screen, not spoken).
Keyboard: Space = play/pause, arrow keys = back/next.

## Files

- `public/index.html` lesson picker
- `public/lessons/*.html` one self-contained file per topic (no other files needed)
- `public/lessons/manifest.json` class, term, week, subject and topic for each file, for linking to curriculum topics in school_app. `file` values are relative to `public/`.

## Using in school_app

Link a topic to `/lessons/<file>.html`, or upload each file to the `topic-resources` folder and
attach it to the matching curriculum topic as a resource. Show it in a sandboxed iframe:
`<iframe src="..." sandbox="allow-scripts" />`
