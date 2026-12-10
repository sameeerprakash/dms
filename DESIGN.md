# lockin. — design system

The interface is a working tool (Operate mode): you should know where everything is before you
notice the styling. The look comes from type, colour, spacing and one signature element. It
never comes from decoration.

**Scene.** A student at a bright desk, between classes. The interface is light by default: a
soft grey ground (`#f5f5f7`) with white wells on it, the way grouped lists look on Apple
platforms. A dark theme re-values the same tokens for late-night study; pick it under
Settings → Appearance (Light, Dark or Match system, saved on the device).

## Signature: time you can see

The present is drawn as a blue **now** line moving through time:
- On Overview, the today timeline shades your study window, dims the hours already gone, and
  places sessions as blocks in their subject's colour.
- The planner's week grid uses the same now line.
- The workload page compares *needed* against *available* on one shared scale.

## Colour (tokens in `frontend/src/index.css`)

| Role | Token | Use |
|---|---|---|
| Ground | `canvas #f5f5f7` (dark `#09090b`) | page background |
| Wells | `surface #ffffff` (dark `#131316`) | grouped content, no border |
| Floating | `raised #ffffff` (dark `#1b1b20`) | modals, menus, toasts, graph nodes |
| Text | `ink` / `ink-muted` / `ink-faint` | primary / secondary / tertiary (all ≥ 4.5:1 on wells) |
| Action | `accent #0a66d8` | primary buttons (white text passes AA) |
| Now | `now #0a7aff` | now line, active nav icon, focus ring, today |
| Data | `subject-1…8` | session blocks, week columns, deadline dots, charts |
| State | `ok` / `warn` / `danger` | only where they carry meaning |

Session blocks are tinted with `color-mix` (about 20% planned; done is solid on light, 78% on
dark via `--mix-done`). Soft tints use the text colour at low opacity (`bg-ink/[0.04]`), never
white or black, so every component works in both themes. Light is the default in
`index.css`; `:root[data-theme="dark"]` overrides the tokens, and a script in `index.html`
applies the saved choice before first paint. There are no coloured side stripes and no gradients.

## Type

The system font stack (SF Pro on Apple devices, Inter elsewhere):
- Page titles: 34 px bold, using `.text-display` (tight tracking).
- Section titles: 17 px semibold, sitting outside the well.
- Body text: 14–15 px.
- All numbers use tabular figures.
- There are no uppercase labels above headings.

## Shape

- Wells: 18 px radius.
- Rows inside wells: 14 px radius.
- Inputs: 10 px radius.
- Buttons, segmented controls and chips: fully rounded.
- Separators are hairlines at `white / 0.05`.
- Shadows appear only on floating layers (`shadow-pop`, `shadow-lift`).

## Motion

- **Curves:** arrivals use `--ease-out` (exponential). Overlays use `--ease-sheet` (Apple's sheet
  curve). Exits use `--ease-in` and run faster than entrances.
- **Signature moment:** on the Overview, the today timeline reveals left to right (clip-path,
  900 ms). The now marker fades in after it and pulses.
- **Continuity:**
  - The sidebar has one active pill that glides between items.
  - Segmented controls have a sliding thumb.
  - Modals and toasts animate out, and focus returns at once.
  - The now line moves in real time.
- **Feedback:**
  - Buttons and rows press down slightly to `scale(0.97)`.
  - The checkbox tick draws itself.
  - Pages rise in on mount, with blur clearing.
  - List items stagger in, capped at 10 items × 38 ms.
- **Reduced motion:** the distance variables (`--motion-*`) drop to zero, so transitions become
  plain fades. Pulse and shimmer animations stop.
