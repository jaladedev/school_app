# Whiteboard Lessons: Primary 1, First Term (Weeks 1–10)

90 animated lessons, nine per week (one per subject), from the NERDC scheme of work.
Week 10 is revision, in quiz style.

## Use
Open `index.html` in any browser (works offline), then pick a lesson.
Each lesson has Play/Pause, Back/Next, scene progress bars and a "Read aloud" switch
(uses the device's built-in voice; Yoruba text is shown on screen, not spoken).
Keyboard: Space = play/pause, arrow keys = back/next.

## Files
- `lessons/*.html`  one self-contained file per topic (no other files needed)
- `manifest.json`   class, term, week, subject and topic for each file, for linking to curriculum topics in school_app

## Using in school_app
Upload each lesson file to the `topic-resources` folder, then attach it to the matching
curriculum topic as a resource and show it in a sandboxed iframe:
`<iframe src="..." sandbox="allow-scripts" />`
