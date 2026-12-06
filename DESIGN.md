---
name: Skill Studio
description: An editor that writes, checks and exports agent skills
colors:
  paper-white: "oklch(0.99 0 0)"
  graphite-ink: "oklch(0.21 0.01 260)"
  notebook-grey: "oklch(0.975 0.004 260)"
  ruled-grey: "oklch(0.955 0.005 260)"
  margin-grey: "oklch(0.47 0.012 260)"
  hairline: "oklch(0.91 0.006 260)"
  field-edge: "oklch(0.7 0.01 260)"
  studio-blue: "oklch(0.48 0.16 258)"
  focus-blue: "oklch(0.55 0.15 258)"
  correction-red: "oklch(0.53 0.19 27)"
  highlighter-amber: "oklch(0.6 0.14 70)"
  approved-green: "oklch(0.52 0.12 155)"
typography:
  headline:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.55
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  prose:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.33
  editor:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.75
  code:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  control: "6px"
  container: "8px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-solid:
    backgroundColor: "{colors.studio-blue}"
    textColor: "{colors.paper-white}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 12px"
  button-outline:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.graphite-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 12px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.margin-grey}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 12px"
  button-ghost-hover:
    backgroundColor: "{colors.ruled-grey}"
    textColor: "{colors.graphite-ink}"
  button-small:
    typography: "{typography.body}"
    height: "28px"
    padding: "0 8px"
  input:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.graphite-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 10px"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.margin-grey}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 10px"
  nav-item-active:
    backgroundColor: "{colors.ruled-grey}"
    textColor: "{colors.graphite-ink}"
  panel:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.graphite-ink}"
    rounded: "{rounded.container}"
    padding: "16px"
  panel-raised:
    backgroundColor: "{colors.notebook-grey}"
    rounded: "{rounded.container}"
    padding: "24px"
  app-bar:
    backgroundColor: "{colors.paper-white}"
    height: "48px"
    padding: "0 24px"
---

# Design System: Skill Studio

## Overview

**Creative North Star: "The Lab Notebook"**

Skill Studio looks like a well-kept lab notebook: ruled, quiet pages where the writing and the findings about it are the content, and the instruments stay out of the way. The page is near-white paper with cool graphite text. Structure comes from hairline rules and generous whitespace, not from boxes, shadows or color. When something needs attention, it gets a precise mark: a wavy underline under the problem, a red strike and a green insertion in a diff, a short bar for a score.

Components are refined and restrained, and the text stays clean and easy to read. Controls are compact and mostly ghost buttons, so a screen full of tools still reads as a page of text. One color, Studio Blue, marks the thing you act on, the item that is selected and the block in the brand mark. Everything else is graphite, grey and paper. The interface is light only and works for one person at a desk, for long sessions of reading and editing.

The same notebook extends to what the product hands out. Generated fix reports are standalone HTML documents in the same tokens, so a report reads like a page torn from the app.

**Key Characteristics:**
- Near-white paper, graphite ink, cool greys at hue 260; one blue accent.
- Flat surfaces separated by 1px hairlines; shadows only on things that float.
- Geist for the interface, Geist Mono for the skill text, code and data.
- Compact 32px controls, ghost by default, one solid button per view.
- Meaning carried by marks (underlines, strikes, insertions, bars), each paired with text.

## Colors

A cool, nearly achromatic palette with a single saturated blue and three status hues used only as marks.

### Primary
- **Studio Blue** (oklch(0.48 0.16 258)): the solid button, links, the selected or active state, the caret in the editor, score bars and the single colored block in the brand mark. Tinted at 5% for the editor's active line and 18% for text selection.
- **Focus Blue** (oklch(0.55 0.15 258)): focus rings and the border of a focused field. Rings render at 35% opacity outside the element.

### Neutral
- **Paper White** (oklch(0.99 0 0)): the page, panels, fields and popovers.
- **Notebook Grey** (oklch(0.975 0.004 260)): raised panels such as the provider form and the report's notes.
- **Ruled Grey** (oklch(0.955 0.005 260)): hover and active fills for ghost buttons and navigation, empty meter tracks, table header bands.
- **Graphite Ink** (oklch(0.21 0.01 260)): all primary text and the brand mark's outline rows.
- **Margin Grey** (oklch(0.47 0.012 260)): secondary text, labels, counts, editor gutters, inactive navigation.
- **Hairline** (oklch(0.91 0.006 260)): every divider and panel border.
- **Field Edge** (oklch(0.7 0.01 260)): borders of inputs, selects, checkboxes and outline buttons. At 2.6:1 on Paper White it is below the 3:1 that WCAG 1.4.11 asks of control edges; lightness 0.64 (3.3:1) is the smallest change that passes.

### Status
- **Correction Red** (oklch(0.53 0.19 27)): errors, destructive actions, deleted text in diffs, the underline under an error finding.
- **Highlighter Amber** (oklch(0.6 0.14 70)): warnings and the wavy underline under a finding.
- **Approved Green** (oklch(0.52 0.12 155)): inserted text in diffs, fixed status, score gains.

### Named Rules
**The One Blue Rule.** Studio Blue is the only accent. It marks what to act on or what is selected, never decoration. A second accent hue is a bug.

**The Mark, Not Fill Rule.** Status colors appear as marks: an underline, text color, a 10% tint behind deleted or inserted text, a small square or a bar. Never fill a large surface with red, amber or green.

**The Amber Contrast Rule.** Highlighter Amber is below 4.5:1 on Paper White. Use it for underlines, dots and bars; for amber text, darken it (lightness 0.52 or lower).

## Typography

**Interface Font:** Geist (with system-ui, sans-serif)
**Skill Text and Code Font:** Geist Mono (with ui-monospace, monospace)

**Character:** A neutral grotesque for the interface and its monospaced sibling for the material being edited. The pairing keeps the line between tool and content visible without any change in tone. Text is clean and easy to read before anything else.

### Hierarchy
- **Headline** (600, 1.5rem, 1.33, -0.025em tracking): page titles such as Skills and Settings. One per page.
- **Title** (600, 1.125rem, 1.55): section headings inside a page, like AI providers and GitHub.
- **Body** (400, 0.875rem, 1.5): the default for controls, tables, lists and messages.
- **Prose** (400, 0.875rem, 1.625, max 65ch): explanations, finding advice and descriptions.
- **Label** (500, 0.75rem, 1.33): field hints, counts, badges and table metadata, usually in Margin Grey.
- **Editor** (Geist Mono 400, 0.9375rem, 1.75, max 80ch): the SKILL.md editing surface.
- **Code** (Geist Mono 400, 0.75rem): skill ids, rule ids, paths, excerpts and diffs.

### Named Rules
**The Readable First Rule.** Body text never goes below 0.875rem and secondary text never below 0.75rem. Prose stops at 65ch, the editor at 80ch.

**The Mono Means Material Rule.** Geist Mono is for the skill's own text, code, ids, paths and data. Never use it to make the interface look technical.

## Layout

A slim sticky top bar (48px) holds the brand mark and two navigation links, so the editor keeps the full window. Pages below it use a single column with 16px side padding, 24px from the md breakpoint. The editor and the analysis sidebar sit side by side on wide screens and stack on narrow ones; a draggable divider resizes them, and each panel scrolls on its own.

Spacing is built on a 4px unit. Tight groups use 4–8px gaps, related controls 12px, sections 16–24px. Lists and tables separate rows with hairlines, not gaps.

Breakpoints: below 768px the editor drops its gutter and pads 16px; from 1024px the skills table shows its column headers.

## Elevation & Depth

The system is flat. Surfaces sit on the page with hairline borders and, at most, a step from Paper White to Notebook Grey. Shadows exist only for elements that float above the page: popovers, menus, hover cards, dialogs, drawers and toasts. The sticky top bar uses a 95% opaque page fill with a backdrop blur so text scrolling under it stays legible.

### Shadow Vocabulary
- **Float** (`box-shadow: 0 8px 24px -8px color-mix(in oklch, var(--foreground) 25%, transparent)`): editor hover cards and popovers.
- **Overlay** (`box-shadow: 0 1px 2px oklch(0 0 0 / 0.06), 0 8px 24px -8px oklch(0 0 0 / 0.16)`): ui-sdk menus, selects and dialogs (its `--ui-shadow`).

### Named Rules
**The Flat Page Rule.** Anything that is part of the page is flat. A shadow means "this is floating and will go away".

## Shapes

Gently rounded and consistent: 6px corners on every control (buttons, inputs, navigation items, menus) and 8px on containers (panels, tables, lists, empty states). Status pills and the report's status badges are fully round. Borders are always 1px; dashed hairlines mark an empty state or a drop zone. The brand mark is four rounded bars (1.5 units of radius on a 20-unit grid).

## Components

### Buttons
Quiet tools, refined and restrained: most actions are ghost buttons that only fill on hover.
- **Shape:** gently rounded (6px), 32px high, 28px for the small size, 12px side padding.
- **Solid:** Studio Blue with Paper White text. At most one per view, for the main action (New skill, Save, Connect).
- **Outline:** Paper White with a Field Edge border; secondary actions next to a solid button.
- **Ghost:** transparent with Margin Grey text; fills Ruled Grey and turns Graphite Ink on hover. The default for toolbar, row and dismiss actions.
- **Icon:** a 32px square ghost button with an `aria-label` and a 16px Lucide icon.
- **Focus:** a 4px Focus Blue ring at 35% outside the button.
- **Pending:** the cursor shows progress and the label says what is happening ("Creating…").

### Inputs / Fields
- **Style:** Paper White, Field Edge border, 6px corners, 32px high; labels above in Label type.
- **Focus:** the border turns Focus Blue and a soft Focus Blue ring appears.
- **Error:** Correction Red border with the message below in Correction Red, naming the problem and the fix.

### Navigation
- **Style:** two text links with 16px icons in the top bar, 32px high, 10px side padding, 6px corners.
- **Default:** Margin Grey text. **Hover:** Ruled Grey fill, Graphite Ink text. **Active:** Ruled Grey fill, Graphite Ink, weight 500, `aria-current="page"`.

### Panels / Containers
- **Corner Style:** 8px.
- **Background:** Paper White on the page, Notebook Grey for a form or note that needs to stand apart.
- **Shadow Strategy:** none (see Flat Page Rule).
- **Border:** 1px Hairline; dashed for empty states.
- **Internal Padding:** 16px, 24px from md for forms.

### Tables and Lists
- **Style:** an 8px-rounded hairline frame; rows divided by hairlines; headers in Label type, uppercase with wide tracking, on Ruled Grey.
- **Numbers:** right-aligned, tabular figures.

### Finding Marks (signature)
The editor underlines each finding with a wavy line: Highlighter Amber at 70% for warnings and suggestions, Correction Red at 75% for errors, 3px below the baseline. Hovering one opens a hover card (Float shadow, 8px corners) with the finding, its advice and the fix actions.

### Diffs (signature)
Every proposed or applied change shows the deleted text struck through on a 10% Correction Red tint and the inserted text on a 10% Approved Green tint, in Geist Mono. The same treatment appears in the Fix all timeline, the findings list and the generated fix report.

### Score Meters (signature)
A label and value above a 6px track in Ruled Grey with a Studio Blue fill. In reports the fill turns Highlighter Amber below 80 and Correction Red below 60. Built on the ui-sdk `meter` parts with `role="meter"`.

## Do's and Don'ts

### Do:
- **Do** keep Studio Blue for the one action or selection that matters on a screen (The One Blue Rule).
- **Do** separate content with 1px Hairline rules and whitespace before reaching for a panel.
- **Do** pair every status color with text, an icon or a label, so meaning never depends on color.
- **Do** use ghost buttons by default and one solid button per view.
- **Do** give every control an edge of at least 3:1 against the page and a visible focus ring. Field Edge does not meet this yet (see Colors).
- **Do** use tabular figures for scores, counts and any column of numbers.
- **Do** honor `prefers-reduced-motion`; transitions are color changes only, and they turn off when motion is reduced.
- **Do** build generated reports and documents from these same tokens.

### Don't:
- **Don't** add a second accent color, gradients, or tinted surfaces beyond the Notebook Grey step.
- **Don't** put shadows on panels, cards or tables that are part of the page (The Flat Page Rule).
- **Don't** set Highlighter Amber as small text on Paper White (The Amber Contrast Rule).
- **Don't** use Geist Mono to decorate interface text (The Mono Means Material Rule).
- **Don't** add a dark theme by inverting tokens; the system is light only until a dark set is designed.
