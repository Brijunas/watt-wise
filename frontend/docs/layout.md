# Frontend layout

How screens are laid out in `frontend/` and `admin/`: breakpoints, the app shell, content width, and the patterns for comparison results, charts and result states. Colours, type and components are in [style.md](style.md); accessibility rules in [accessibility.md](accessibility.md).

## Breakpoints

The MUI theme uses Material Design 3's window classes:

| Key   | From | Class       | Typical screens        |
| ----- | ---- | ----------- | ---------------------- |
| `xs`  | 0    | compact     | Phones (320–430)       |
| `sm`  | 600  | medium      | Small tablets          |
| `md`  | 840  | expanded    | Tablets, small laptops |
| `lg`  | 1200 | large       | Laptops (1280–1536)    |
| `xl`  | 1600 | extra-large | FHD (1920)             |
| `xxl` | 2400 | —           | 2K and wider           |

Every screen works from 320px wide and at 200% text without horizontal page scroll; only charts and tables scroll inside their own box.

## App shell

| Width       | Navigation                  | App bar                                                                                          | Content                             |
| ----------- | --------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------- |
| under 600   | Bottom bar, icon over label | Logo 32px (36 from 360, 40 from 400), glow switch, theme menu, account menu (holds the language) | One column, 16px gutters            |
| 600–1199    | Rail, 88px, icon over label | Logo 48px, + EN/LT button                                                                        | Max 1120px, 24px gutters            |
| 1200–1599   | Drawer, 256px               | Glow switch shows its "Glow" label from 840px                                                    | Max 1120px, 40px gutters            |
| 1600–2399   | Drawer                      | Same                                                                                             | Max 1440px with a 340px side column |
| 2400 and up | Drawer                      | Same                                                                                             | Max 1600px with a 380px side column |

The app bar is 56px tall under 600 (also in landscape) and 64px from 600, with 44px controls (40px under 400, where its gutters shrink to 8px); the logo's trailing space is a quarter of its height (the cap height of WISE). The app bar's icons stay 24px at any text size, and the Admin chip shrinks with an ellipsis, down to nothing, so the controls always stay on screen. The EN/LT button shows the current language's code and opens the language menu. The side column sits inside the content cap, beside the page from 1600 and after it below. The bottom bar is at least 56px tall and grows when a label wraps; a selected label keeps its size. The shell publishes the space its fixed bars take as `--ww-shell-inset-top`, `-start` and `-bottom` on `html` (the bottom one measured), so the main content, `scroll-padding` and the update prompt stay clear of them.

The logo links to the home page (`/`). The side column sits 24px from the page; the rail's labels use the caption size. The rail's gutters are 4px and its items have no inline padding, so a label has 80px, enough for the longest ("Consumption" is 76px, "Suvartojimas" 73px); a label that doesn't fit at larger text hyphenates where the browser can for the page's language (`hyphens: auto`) and otherwise breaks inside the word only as a last resort, staying inside the rail. The bottom bar's labels follow the same rule (`hyphens: auto`, `overflow-wrap: break-word`, in `bottom-navigation-action-theme.ts`): at 320px with 150% or 200% text a long Lithuanian label hyphenates and never breaks mid-word without a hyphen, and the bar grows. The Settings list and About's data sit in a Card, and About shows `PageLoading` while it loads.

The frontend's destinations are Home, Consumption (`ElectricMeterRounded`) and About. Consumption needs a session: a visitor who opens it goes to sign-in and back.

The admin's app bar shows the same logo lockup followed by a small "Admin" chip (`surface2`, `text.secondary`, translated), also on its minimal bar; the mark is untouched. The current item's indicator uses the gradient. Focused content keeps clear of the fixed bars (`scroll-padding`). The theme button opens a menu (Light, Dark, Follow device); the frontend's account menu holds Settings (a page linking to change password and devices) and Sign out at every width and the language below 600px, and for a visitor sign in and sign up; the admin's account menu holds Sign out and the language below 600px.

**Signed-out pages** (sign-up, check email, confirm email, resend confirmation, sign-in, forgot and reset password, the admin's sign-in and no-access) have a minimal app bar (logo, glow switch, theme menu, language) with no account menu (the sign-in and sign-up forms link to each other), no bottom bar, rail or drawer, and centred content. The visitor menu (Sign in, Sign up) stays only on public pages that use the full shell, such as About.

## Consumption pages

`/consumption` lists the account's objects as clickable cards, sorted by the current language's collator (numeric, stable; the API returns creation order), with Add object; `/consumption/:id` is one object's page: its permitted power, Import (the region's primary button), Edit and Delete, and the readings region. The create/edit form is a Dialog, full screen under 600px; the delete confirmation is a Dialog at every width with the focus on Cancel. After create, focus goes to the new page's heading; after delete, to the list's heading with a status notice. The created and deleted notices come from router state, read once.

- **The object's page** reads its object from the list query (there is no GET by id); an unknown id shows "Object not found".
- **Delete** is an outlined button in the default colour. Its confirmation names the object and warns that its readings are deleted too.
- **Name and permitted power.** The name field has no HTML `maxLength`. The permitted power accepts "," or "." as the decimal separator, at most 9 integer digits (stricter than the server) and 3 decimals, must be above 0, and empty means none. "kW" is in the field's label, not an adornment, so screen readers read it. The power shown in text has the decimals its value has.

### Readings region

The h2 "Readings" under the object's card (S7.8); every new button in it is outlined or text, so Import stays the page's one gradient button.

- **Opening.** The region asks for today in Vilnius and opens on the Vilnius day of the energy type's `lastStartUtc` (ESO data lags, so today is usually empty), or today when there is none. The range stays where the user puts it, whatever a write does; a change of energy type keeps a chosen range. It lives in component state, not in the URL. The extent ("Stored readings: …") and "Go to the last day with readings" show above the table; activating that button moves the focus to the heading, since the list starts again on the new range and the button leaves with it.
- **Controls card.** The energy type as the segmented choice (P+ consumed, P- returned to the grid), and From and To as native date fields (`lang` set to the app's language) with a Show button, stacked under 600px and in one row from 600 (Show as tall as the 56px fields), so a typed date doesn't refetch per keystroke. The zod schema mirrors the API: real days in years 1 to 9000, From not after To, at most 37 months. E8's period selection may bring MUI X pickers; they aren't installed.
- **Controls stay.** Once the range is known the controls never leave the screen: a type change or a Show keeps the focus and what is typed, and a failed range (a 400 marks From and To) keeps them usable so the range can be changed.
- **Table widths.** One table at every width (`table-layout: fixed`, so an appended page doesn't measure the earlier rows again), with column widths and a minimum width in rem (18rem under 600px, 30rem from it). Cells pad 8px sideways under 600px, so at 320px and normal text the time column holds a source word like "Importuotas" whole, and "Source," keeps its comma.
- **Table scroll box.** The table sits in its own scrolling box, which is `position: relative` so the hidden Actions header stays inside it and the page itself never scrolls sideways. At 320px or 200% text the table is wider than its box and the box scrolls sideways, instead of squeezing the columns.
- **Table cells.** A time or a kWh value never breaks across lines. kWh is right-aligned with tabular figures and always three decimals, so the decimal points line up under the right-aligned header. A `tbody` per Vilnius day has a day header row (`scope="rowgroup"`), so a row shows the time only; a day with a clock change (23 or 25 hours) shows the zone's name on every row, which tells the two 03:00 apart. Under 600px the source folds into the time cell. Each row has one menu button (Edit, Delete) opening the region's one shared menu.
- **Paging.** 1000 readings a page, loaded by "Load more"; each page is its own query in a chain, so a write refreshes them all and the cursors stay continuous. At most 10 pages (10,000 rows) are loaded at once: then the region says to choose a shorter range, with a button that focuses From. This bounds the rows in the DOM and the refetches after a write; virtualisation would hide rows from screen readers and find-in-page. When the last page arrives the focus moves to the table region, which is named "Readings table" ("Rodmenų lentelė").
- **Add reading.** A dialog (full screen under 600px): Date (the range's last day), Resolution 15 minutes or 1 hour, Time (a choice from the day's real UTC slots, so a clock change day lists 23 or 25 hours and the repeated hour shows its zone name), kWh, and "If a reading is already stored" with Overwrite as the default. The resolution defaults to the predominant one among the loaded readings, else the last ones seen (the opening day's), else 1 hour; the API has no per-object figure. "Keep stored" that finds a reading keeps the dialog open with an info Alert. A slot outside the shown range says so in the notice and doesn't move the range.
- **Edit and delete.** Edit is a dialog with the time read-only; a single delete confirms with the focus on Cancel. Delete in range confirms with the applied range's count (never the unsent From and To) and sends that range. A reading that is already gone says so and the list is read again. Notices use the polite live region for screen readers and are sticky at the top of the viewport (below the fixed bars, on a page-background strip so no row shows above it) while the region is scrolled, so a write far down a long list shows its outcome where the user is; a notice stays until the next one replaces it or the range or energy type changes (no timeout, WCAG 2.2.1). After a delete the heading takes the focus. A time with its zone name uses a plain space ("03:00 GMT+3"), also in Lithuanian.

### Import screen

`/consumption/:id/import` (S7.7): the h1 "Import readings" with the object's name under it, then a progress circle with "Choose file" (the region's one gradient button) under it; the circle is also the drop target, and dropping several files shows "Drop one file" and parses nothing.

- **The four steps.** Reading the file (the parser in its Web Worker; a question about slots the file gives twice, with Later pre-selected, comes here), Checking the data, Comparing with stored readings (a dry run with `overwrite`; a conflict dialog follows only when stored readings differ, with Overwrite pre-selected or "Keep stored, fill missing"), Saving. A visually hidden `role="status"` announces "Step k of 4: <step>"; step 2 passes too fast to announce unless the removal notice shows, so it is announced only then.
- **Removal notice.** After the parse, a dialog (Continue or Cancel only) lists the columns left out as written, the Q+/Q- row counts, that the file name isn't kept, and the fixes. It shows only when a column or a Q row was left out; the file name alone never triggers it. Without it the fixes are in the summary panel.
- **Circle.** A custom SVG sized in rem (12.5rem under 600px, 15rem from 600px: 200px and 240px at the default text size), its stroke 12 units of a 240-unit box (10px at 12.5rem): `surface2` track, `primary.main` arc, clockwise from 12 o'clock, a quarter per step, no gradient or glow. `role="progressbar"` named "Import progress", `tabIndex=-1`: the focus goes back to it after each dialog closes.
- **Dialogs.** Full screen under 600px, MUI's centring from 600 to 839px, and from 840px centred horizontally on the circle and, when it fits, vertically too (measured on open and on resize; 16px from the sides, a Zoom from the circle's centre). A dialog may use the viewport's height less 32px top and bottom: when centring on the circle would push it past that, it moves up or down to fit, and its content scrolls only beyond that. The choice (the radios) comes before the examples in the duplicate and conflict dialogs, so it is in view however many examples there are; under 600px the conflict examples are a stacked list instead of a table. Escape or Cancel (the error panel's too) leaves for the object's page, whose heading takes the focus; a click on the backdrop does nothing. One `ImportDialog` shell serves the three questions (duplicate slots, conflict, removal notice), and its phase guard also covers Try again and New file. The samples table's caption ("Examples of differing readings") sits above the table, like the stacked list's. Sample times carry the zone's name (`formatVilniusSampleTime`).
- **Ways back.** Every way back from the import screen carries `{ fromImport: true }` in the router state, which is what gives the object page's heading the focus (read once). Cancel and Escape do; the browser's Back button doesn't refocus the heading.
- **Cache.** The import mutation invalidates the objects list tag only after a successful commit, never after a dry run or a failure, which is not RTK Query's default ([architecture.md](architecture.md#api-client)); a committed import also invalidates the object's readings.
- **Success.** The circle completes and a check mark draws in about 400ms (static under `prefers-reduced-motion`); after 1.5s the object's page opens with a status notice, "Imported N readings." A commit that writes nothing (everything was already stored) is kept and says so ("No new readings: everything in the file is already stored.", or, when "Keep stored, fill missing" kept differing readings, "No readings were saved: your stored readings were kept.", each with the permitted power change appended when there was one), and the import screen announces the same. A file is taken only while the screen is idle; a drop beside the circle is ignored, so the browser never opens it.
- **Failure.** The arc stays where it stopped, the centre says "Stopped", and the error panel's h2 takes the focus. A wrong file lists each error kind with its count, lines, columns or rows (a kind about the whole file or its header, such as an empty file, a daily export or missing columns, shows its text alone, with the column names for the column kinds), and offers the contained "New file" (back to the start, focus on Choose file); a failed worker or API step shows its message and offers the contained "Try again", which reruns that step. Cancel (outlined) goes to the object's page.

## Comparison results

The results screen (E14) is built to these rules; the reviewed prototype is the reference.

- **Context bar** at the top: the place, the analysis period with its data coverage and a "Change period" dialog, and the cost basis (per month by default, per year) as a segmented choice that recalculates every amount.
- **Hero:** the lowest-cost grid + supplier combination, labelled as such, with the saving per the cost basis, one primary action, and today versus lowest cost.
- **Baseline:** the current setup as its own strip, not inside the ranking; every saving is relative to it.
- **Ranking:** tabs for grid + supplier, supplier plans and grid plans; "Lowest cost" (never "Best for you") marks the cheapest; pricier options say so in red with an arrow and text; exchange-price options carry "Past prices" and "What you would have paid at past exchange prices. Not a forecast."
- **Cost breakdown:** choosing a ranked option shows that option's own total, difference, terms and monthly series, and moves focus to the breakdown heading. Its note follows the data (where it saves most, or in how many months it costs more).
- **Phones:** a "Jump to the ranked plans" link under the hero.

## Charts

- Current setup in `fieldOutline` against the selected option in the vertical gradient; no glow.
- A visible € axis with gridlines; the axis grows with text, stays pinned while the chart scrolls, and never covers a focused month.
- Every month (or bucket) is a button whose accessible name holds its values. A persistent values panel above the chart shows the focused, tapped or hovered month — no floating tooltip.
- A "Show the numbers as a table" disclosure with the same data.
- Forced colors: series in `CanvasText` and `Highlight`.
- Below 840px, a hint says to swipe; focusing a month scrolls it fully into view in both directions.

## Result states

Each state says what happened and what to do next, with one main action: loading (skeleton, `aria-busy`); no usage uploaded; only part of the period has data (amber); current plans not entered (ranking still available); exchange prices unavailable (fixed-price plans still ranked); already on the cheapest setup (green); a tie (both share first place and the "Lowest cost" mark; cards stack when they don't fit); calculation error. The reviewed prototype has each in English and Lithuanian.
