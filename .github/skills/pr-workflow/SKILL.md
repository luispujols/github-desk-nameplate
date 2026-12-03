---
name: pr-workflow
description: Prepare issues, commits, validation, and pull requests for this repository.
---

# Pull request workflow

Use this guide for contributions to the nameplate designer. Follow the writing
rules in [unslop](../unslop/SKILL.md) for issues, commits, documentation, and pull
requests.

## Start with an issue

Open an issue before implementation. Use these headings.

- `## Problem` describes the observed behavior or missing capability.
- `## Plan` describes the intended change and its limits.
- `## Acceptance criteria` lists outcomes that a reviewer can check.

Read the current code and related issues before choosing an approach. Record
user-facing product behavior in `docs/github-pages.md` when it changes.

## Prepare the branch and commit

Check the current branch, intended base, and worktree status. Preserve unrelated
edits. Use a separate feature branch based on the project default branch for
independent work. Use an existing branch as a base only when the contribution
depends on it. Do not merge `origin/main` unless the branch needs that update.
Follow the current project flow rather than copying another pull request's
branch history.

Keep commits focused. For Copilot App contributions, end the commit message with
this trailer.

```text
Co-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>
```

## Check behavior

Add a Playwright regression test for new or changed user interface behavior.
Use the existing suite in `tests/` and commands in `package.json`.

```sh
npm test
node --check github-pages/app.js
git diff --check origin/main
```

Use the intended base instead of `origin/main` for a contribution with a different
base. Playwright starts its own server on port 4173 and refuses to reuse a running
server. Check that results belong to this checkout.

Cover desktop at 1280x800, mobile portrait at 390x844, and mobile landscape at
844x390. Keep buttons and grid spots easy to tap. Keep vertical whitespace small
on mobile landscape layouts. Check the changed interactions by hand in the
Copilot App Browser canvas, where the user can watch.

Separate automated results, synthetic pointer checks, and manual browser checks.
State whether physical-device touch and scrolling were tested. Browser emulation
does not establish physical-device behavior. For documentation-only changes,
skip product tests that cannot exercise the change and explain why. Validate any
helper code that the contribution adds.

## Capture before and after

Skip screenshots for documentation-only contributions. For visible changes,
capture Before from `main` and After from the contribution branch. Use separate
previews so neither capture requires overwriting work. Use the same mobile
viewport, zoom, crop, and relevant application state. Name any deliberate state
difference, such as a new active mode. Also check the other two viewports.

Compare the result with [#4](https://github.com/luispujols/github-desk-nameplate/pull/4)
and [#6](https://github.com/luispujols/github-desk-nameplate/pull/6). Their images
use a dark rounded phone frame, numbered boxes, and a short matching legend.
Before uses red `#cf222e`. After uses blue `#0969da`. Keep both outputs at
820x1430. Store captures and generated images outside the repository.

Use `annotate-screenshot.py` with Python 3 and Pillow 10.1 or later. Install Pillow
only if its import fails. Coordinates are source-image pixels. Crop and box
values are `x,y,width,height`. Boxes are relative to the selected crop. Each box
matches the note at the same position in the argument list. Supply one to three
box and note pairs.

```sh
python3 .github/skills/pr-workflow/annotate-screenshot.py \
  --input /tmp/before.png --output /tmp/before-annotated.png \
  --label Before --crop 0,180,390,590 \
  --box 90,100,180,40 --note "Dots need individual taps."
```

Run the same command for the branch capture with `--label After` and its notes.
The helper preserves the crop's proportions and pads unused space. It rejects
boxes outside the crop and notes that do not fit.

Before annotating, open the images in #4 and #6. Note their frame, box
weight, badge shape, legend layout, and colors, and match them. When you
change the helper, draw callout badges and legend badges with its one
`badge()` function so both match.

Before upload, open both final images at about 600px wide. Check that every
number badge has a filled red or blue background with a white number. Check
that boxes, numbers, and notes are readable. Also inspect both images at the
width they will appear in the pull request's two-column preview, about 250px
for an 820px image. Confirm the notes and badges remain readable there. If
they do not, revise the annotation layout or shorten the notes, regenerate
both images, and repeat both size checks. Upload the generated images as pull
request attachments rather than committing them.

## Submit for review

Run a rubber-duck review of the final changes. Resolve concrete findings before
submission. Compare the description and evidence with #4 and #6, but do not copy
their limitations. In particular, #6's synthetic checks do not replace a
Playwright regression test.

Push the branch and use the native Copilot App pull request flow. Keep the
description short and use these headings.

```markdown
## Summary

- Describe the behavior or contributor guidance that changed.

## Before and after

Include matched annotated images, or state that a documentation-only change
has no visible product change.

## Tests

- Name regression coverage and relevant cases.

## Validation

- Report commands and manual checks with their actual results.
- Disclose unverified physical-device behavior for touch changes.

Closes #N
```

Replace `#N` with the issue number. Use descriptive image alt text and a
two-column Before and After table for visible changes. Do not claim checks that
were not run. Do not add an Agent assessment when the setting is off. Do not
merge unless the user asks.
