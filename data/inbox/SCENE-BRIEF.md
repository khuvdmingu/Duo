# Scene brief (shared by all scene-writing agents)

You write picture scene descriptions, topic tags and an optional motion for a Korean learner's English vocabulary app (Duolingo English Test prep, B2–C1 words). An image model will draw each scene as a small flat-vector flashcard picture in a fixed night palette; style and layout are added separately, so do NOT describe style, colors or layout.

## Input line (tab-separated)
`id  pos-list  Korean senses (most common first; other parts of speech prefixed like v: n: adj:)  example sentence  [previous scene, if any]`
Draw the FIRST (most common) Korean sense, for the primary part of speech (the part after # in the id).

## Output line — exactly 6 fields separated by `|`
`id|short meaning in English (2–6 words)|scene|tags|weak|motion`

- **scene**: ONE concrete, instantly readable situation in English, 15–35 words, that makes the meaning obvious at a glance on a phone-sized card. One clear focal subject. Everyday, study, campus, work or nature settings; simple friendly people are fine. Abstract words need a visual metaphor or a situation that only that meaning explains, and must be distinguishable from near-synonyms (e.g. "thus" = cause then result: no umbrella → soaked in rain).
- The picture must contain NO text, letters, numbers or readable signs. Papers, screens, calendars, charts show only simple shapes or lines. Simple symbols (arrows, check marks, hearts, question marks) are allowed.
- Keep medical, crime, conflict, sexual or political words neutral and non-graphic (no blood, injuries, weapons in use, nudity). Use an educational or news-like situation.
- **tags**: comma-separated keys, 1–3 topic keys plus any trait keys that apply. Topics: campus (school, university, study), work (jobs, business, money, industry), science (science, technology), health (body, illness, medicine), society (government, law, crime, history, public issues), nature (animals, plants, weather, environment), daily (home, food, shopping, travel, objects), culture (art, media, sport, entertainment, religion), feeling (emotions, personality, attitudes), thinking (reasoning, ideas, language, communication), change (increase, decrease, amount, size, degree, time), relation (connection, comparison, cause and effect). Traits: abstract (an idea or quality, not a visible thing), academic (common in lectures, papers, reports), function (linking or grammar word: conjunction, preposition, discourse adverb).
- **weak**: `1` if even your best picture could easily be misread as a different meaning, or the word is a function/grammar word; otherwise `0`. Be honest — weak words get rewritten by a stronger model.
- **motion**: at most one key, ONLY if a simple motion clearly reinforces the meaning; otherwise leave empty. Keys: rise (increase, grow, improve), fall (decrease, decline, drop), wave (fluctuate, vary, swing), expand (spread, enlarge, extend), shrink (contract, compress), shake (anger, shock, tremble, crack), drop (collapse, crash, sink), pulse (urgent, vital, excite, emphasize), spin (rotate, cycle, convert), merge (combine, unite, integrate), split (separate, divide, isolate), ripple (influence, spread outward, infect), glow (precious, inspire, idea, hope), pan (survey, explore, overview). Most words should have no motion.
- Never use `|` inside a field. No tabs.

## Good examples
`infer#v|reach a conclusion from clues|a person looking at a dripping umbrella and wet footprints by a door, with a thought bubble above their head showing a rain cloud|thinking,abstract|0|`
`but#prep|except|a lively party inside a bright window with many friends, while one person stands alone outside the door|relation,function|1|`
`fluctuate#v|go up and down|a tiny person riding a little cart up and down along a wavy line that rises and falls across the scene like a roller coaster|change,academic|0|wave`
`comprehensive#adj|including everything|one huge umbrella that completely covers a whole cluster of different objects underneath it — a house, a tree, a car, books and a bicycle — with nothing left outside|thinking,abstract,academic|0|`
`regulation#n|official rule|a factory safety inspector holding a clipboard checklist beside a machine fenced off by a neat safety barrier, with a big shield symbol above the machine|work,society|0|`
