# AGENTS guide for `aquifer-wars`

## Copy and languages

- Read `docs/COPY_STYLE_LINT.md` before writing or changing any sentence a player can see, in Chinese or English.
- The Chinese sentence is the key of its English version in `src/i18n/en.ts`, for the story campaign in `src/i18n/en.story.ts`. Change both in the same commit and keep the placeholders `{0}`, `{1}` equal.
- Do not edit `src/engine/`, `src/data/`, `src/ai/` or `src/map/` for the sake of wording.
- The story campaign (`src/campaign/`) exists in both languages. Its Chinese lines are also printed in `docs/NARRATIVE_BIBLE.md`, and the voices of the English ones are in section 2 of the copy guide.
- The about panel carries the scope statement once per language. Add no other disclaimer.
- After the change run `npm run lint:copy` (ERROR must be 0; look at each WARNING once) and `npm test`. When `tests/fonts.test.ts` names missing characters, run `scripts/fonts.py` again.
