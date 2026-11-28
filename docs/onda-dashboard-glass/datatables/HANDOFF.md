# نقل العمل إلى جلسة Claude Code على جهازك

## 1. التحضير (مرة واحدة)
1. فكّ ضغط هذا الملف داخل المشروع:
   `C:\Herd\onda-storage\docs\onda-redesign\`
   هذا المجلد للمرجع فقط، ولن يُدمج في الكود.
2. فعّل git محليًا ليصبح أي تعديل قابلًا للتراجع. لا حاجة لـ GitHub ولا لأي رفع:
   ```
   cd C:\Herd\onda-storage
   git init
   git add -A
   git commit -m "Baseline before ONDA redesign"
   ```
   إذا كان git مفعّلًا مسبقًا، فاكتفِ بعمل commit للحالة الحالية.
3. افتح Claude Code داخل المجلد بإحدى طريقتين:
   - تطبيق Claude Desktop ← Claude Code ← اختر المجلد `C:\Herd\onda-storage`.
   - أو من الطرفية:
     ```
     cd C:\Herd\onda-storage
     claude
     ```

## 2. محتوى المجلد
| الملف | الوصف |
|---|---|
| `auth-preview.reviewed.html` | نموذج الدخول والتسجيل **مع** إصلاحات المراجعة (الخيار أ، وهو ما أنصح به) |
| `auth-preview.html` | النموذج **بدون** إصلاحات المراجعة (الخيار ب) |
| `AUTH-REDESIGN.md` | التدقيق واستراتيجية التصميم والمكوّنات المقترحة |
| `design-system/onda-tokens.css` | ألوان ONDA (فاتح / داكن / تلقائي) بصيغة Tailwind v4 |
| `design-system/useAppearance.ts` | مقترح composable لاختيار المظهر |
| `design-system/brand-preview.html` | معاينة نظام الألوان |
| `design-system/README.md` | قواعد استعمال الألوان |

ملاحظة: النموذجان يستعملان الألوان القديمة. اعتمدهما مرجعًا للتخطيط والسلوك فقط. المرجع الوحيد للألوان هو `onda-tokens.css`.

## 3. الطلبات (Prompts) — بالترتيب، طلب واحد في كل مرة

الصق كل طلب في الجلسة المحلية، ولا تنتقل إلى الطلب التالي إلا بعد أن تراجع النتيجة وتوافق عليها.

### Prompt 1 — Audit & plan (no file changes)

```
You are working on ONDA Storage, a Laravel 11 + Inertia.js + Vue 3 + TypeScript + Tailwind CSS v4 app, served locally by Laravel Herd.

Reference material for a planned redesign is in docs/onda-redesign/. Read all of it first, especially:
- AUTH-REDESIGN.md: UX audit, design strategy, proposed Vue components
- design-system/README.md and design-system/onda-tokens.css: the approved brand colour system
- auth-preview.reviewed.html: the approved visual and behavioural reference for the Login and Register pages
Important: the HTML prototype uses an OLDER colour palette. Use it only as the reference for layout, components, interactions, animation and RTL/LTR behaviour. The ONLY source of truth for colours is design-system/onda-tokens.css.

This phase is read-only. Do NOT modify, create or delete any file.

Inspect and report on:
1. Authentication routes (routes/auth.php, routes/web.php) and which auth features are enabled: registration, password reset, email verification, passkeys/WebAuthn, remember-me.
2. The current Login and Register pages and their layouts under resources/js (pages, layouts, shared components).
3. Controllers and FormRequests behind login/register: the exact field names, validation rules, error keys and redirects. Compare them with the prototype's registration fields (Latin/Arabic first and last names, country, wilaya, commune, mobile phone, email, password, password confirmation) and list every difference.
4. How country/wilaya/commune data and the phone prefix are currently provided (props, API, static files).
5. resources/css/app.css, the Tailwind v4 setup, existing theme tokens, fonts, and how dark mode is currently implemented.
6. Whether a useAppearance composable (or a similar theme switcher) already exists, and how localisation and RTL work (vue-i18n, Laravel lang files, shared Inertia props, <html dir>).
7. Existing UI components that could be reused or would conflict, and the project's code conventions (naming, folder structure, linting/formatting).
8. Available checks: npm scripts (build, lint, type-check, format) and PHP tests (Pest/PHPUnit).

Then give me:
- A short architecture summary.
- A gap analysis between the prototype and the real code.
- The exact list of files you propose to create or modify for Phase A (colour system) and Phase B (Login/Register).
- Risks, and open questions I must answer. For example: do wilaya/commune apply outside Algeria, what are the real password rules, and what happens after registration?

Stop and wait for my approval.
```

### Prompt 2 — Phase A: colour system & appearance modes

```
Plan approved. Implement Phase A only: the ONDA colour system and Light / Dark / System appearance modes.

Rules:
- Integrate docs/onda-redesign/design-system/onda-tokens.css into the app's CSS: either as resources/css/onda-tokens.css imported from app.css, or merged into the existing theme. Keep the semantic token names (background, surface, input, foreground, muted-foreground, border, input-border, primary, primary-solid, primary-solid-hover, primary-foreground, primary-text, primary-soft, accent, accent-text, accent-strong, accent-soft, ring, danger, warning, success, info …). If the app already uses shadcn-style names, map them instead of creating duplicates, and tell me how you mapped them.
- Brand constants: ONDA Blue #1B669D and ONDA Green #1C9976. Blue is the primary interactive colour. Green is a restrained supporting accent and never the main call-to-action.
- Do not change any token value without telling me why and showing the WCAG contrast ratio. Normal text must meet WCAG 2.2 AA (4.5:1), and input/checkbox borders must meet 3:1.
- Appearance modes: Light, Dark, System. If a useAppearance composable already exists, keep its API and align it with the token classes (.light / .dark on <html>). Otherwise, adapt docs/onda-redesign/design-system/useAppearance.ts. Prevent a flash of the wrong theme by applying the class inline in the <head> of resources/views/app.blade.php.
- Copy the official logo (docs/onda-redesign/design-system/onda-logo.png and onda-mark.png) into the app's public or asset folder. Never recolour it. On dark or brand surfaces, place it on a white plate.
- Make the existing UI follow the new tokens only where it already uses theme variables. Do NOT redesign any page or component yet.
- No new dependencies unless you ask me first.

When done:
1. Run npm run build and every available lint, type-check and test command. Report the real results, including failures.
2. List every file you changed or created.
3. Make one local git commit, for example "feat(theme): add ONDA colour system and appearance modes". Do NOT push.
Then stop and wait for my review.
```

### Prompt 3 — Phase B: Login & Register redesign

```
Phase A approved. Implement Phase B: redesign the Login and Register pages to match docs/onda-redesign/auth-preview.reviewed.html, using the Phase A tokens for every colour.

Hard constraints — do NOT change:
- Authentication logic, controllers, FormRequests, validation rules, routes, middleware, database schema, the passkey/WebAuthn flow, or any API contract.
- The existing useForm(...) / form.post(route(...)) calls, field names, form.errors handling and redirects. Only templates, styles and frontend presentation logic change.
- Required fields: keep exactly the fields the backend expects. Do not add or remove fields.

Build reusable components (adjust names and folders to the project's conventions):
- AuthLayout: top bar (back to home, language switch, appearance switch), the form card, the brand stage, and the trust line.
- AuthStage + VaultScene: the brand panel with the CSS-3D "vault of protected works" (floating document stack, shield seal, rings, pointer parallax). Use CSS transforms only, no Three.js. The scene pauses when offscreen and has a static version under prefers-reduced-motion.
- AuthField: label, required marker, hint, error message wired to aria-invalid and aria-describedby, and valid/error state icons.
- PasswordInput: show/hide toggle (aria-pressed, updated aria-label, caret and selection preserved), plus Caps Lock and "Arabic characters typed" warnings.
- PhoneInput: country dial prefix, Arabic-Indic digit normalisation (٠-٩ → 0-9) with the caret preserved, and digit grouping on blur.
- SubmitButton: idle / loading / success labels stacked so the width never changes, bound to form.processing, and no double submit.
- FormSection: numbered fieldset for the Register page (Identity, Residence & contact, Account security) with a "complete" state that is hidden from screen readers until it is true.

RTL / LTR requirements (critical):
- The page is Arabic, with dir="rtl" on <html>. Use logical CSS properties only (inline-start/end).
- The email, password, password confirmation, phone and Latin-name inputs have dir="ltr" on both the input and its wrapper. The icon sits beside where the value starts, and the reveal/state icons sit on the far side. Placeholders: exemple@domaine.com and Mot de passe.
- Arabic-name inputs always use dir="rtl".
- Latin fragments inside Arabic messages are wrapped in <bdi>. Arrows mirror correctly in RTL, and the English UI mirrors to LTR.
- Override browser autofill colours so inputs keep the theme in light and dark mode.

Accessibility:
- WCAG 2.2 AA. Full keyboard navigation, visible focus, focus moved to the first invalid field after a failed submit, and an error summary with links to the fields (show the first 4, then "and N more").
- Server errors, including auth.failed, are shown on the right field and in a role="alert" region.
- Browser Back works between Login and Register.
- prefers-reduced-motion disables every non-essential animation.

Responsive: 1440, 1024, 768, 390 and 320 px. Mobile turns the stage into a compact header band. No horizontal overflow.

When done:
1. Run npm run build and every available lint, type-check and test command. Report the real results.
2. List every file changed or created, and which existing files became unused (do not delete them without asking).
3. Make one local git commit, for example "feat(auth): redesign login and register pages". Do NOT push.
Then stop and wait for my review.
```

### Prompt 4 — Verification & QA

```
Verify the Login and Register redesign in the real running app (Laravel Herd, e.g. http://onda-storage.test). Do not change files during this step unless I approve a fix list.

Test and report with evidence:
1. Real flows: successful login, wrong credentials (auth.failed), remember me, forgot-password link, passkey button, registration with valid data, registration with every field invalid, and duplicate email.
2. RTL/LTR: typing, deleting, copy/paste and caret position in the email, password, phone and Latin-name fields; Arabic text in the Arabic-name fields; and the language switch in both directions.
3. Light, Dark and System modes, including the OS switching while the page is open and no theme flash on reload.
4. Responsive layout at 1440, 1024, 768, 390 and 320 px: overflow, clipping, readable text, and the primary button reachable.
5. Accessibility: keyboard-only pass, screen-reader names and labels, contrast of every text/background pair in both themes, and reduced motion.
6. Browser console errors and the Laravel log.

If a browser-automation tool (for example Playwright) is not installed, tell me what you would need instead of installing it silently.
Give me findings ranked Critical / Major / Minor with a proposed fix for each. Wait for my approval before fixing.
```

### Prompt 5 — Later areas (one at a time, after approval)

```
Apply the ONDA design system to: <SIDEBAR | DASHBOARD | FORM INPUTS | DIALOGS>.

Same rules as before:
- Read-only audit first, then propose a plan with a file list and wait for my approval.
- Use only the semantic tokens. Blue is interactive, green is a restrained accent, and the logo is never recoloured.
- No changes to backend logic, routes or data contracts.
- Arabic RTL first, with LTR for technical values; WCAG 2.2 AA; light and dark modes; responsive layouts.
- Reuse the components created for the auth pages where they fit.
- After implementing: build, lint and test, list the changed files, make one local commit (no push), and stop for review.
```

### Prompt 6 — Dashboard shell: sidebar, header, user menu

قبل لصق هذا الطلب، انسخ المجلد `dashboard/` إلى `C:\Herd\onda-storage\docs\onda-redesign\dashboard\`، ثم افتح `dashboard-shell.html` في المتصفح لمراجعة التصميم.

```
Redesign the authenticated app shell (sidebar, header/navbar, user profile menu) to match docs/onda-redesign/dashboard/dashboard-shell.html.
Open that file and read its CSS and JS carefully: it is the approved visual and interaction reference. Colours come ONLY from the ONDA tokens already added in Phase A. The file also defines a few shell-local tokens (--card, --sidebar-hover, --danger-foreground, --tooltip-bg/fg, --indicator); add them to the theme token file for light, dark and system.

PHASE 1 — read-only, do not modify files yet:
1. Find the current shell. It is most likely the Laravel Vue starter kit with shadcn-vue: AppShell, AppSidebar, NavMain, NavUser, NavFooter, UserInfo, UserMenuContent, AppSidebarHeader, Breadcrumbs, AppContent and components/ui/sidebar. Report the real file names, the sidebar variant and collapsible mode, how the nav items are defined (static array, permissions, route names) and how the breadcrumbs are passed.
2. List every hard-coded or untranslated string in the shell. For example, the current Arabic UI shows "Admin Dashboard", "Signed in as", "Settings" and "Log out" in English.
3. Check which UI primitives already exist (DropdownMenu, Tooltip, Sheet, Command, Collapsible) and whether reka-ui / radix-vue is installed.
4. Propose a plan: the files to modify or create, which shadcn-vue primitives to reuse, and which parts of the prototype are new features that need data or decisions. Wait for my approval.

PHASE 2 — implement after my approval:
Layout:
- Three separated layers: the canvas (--background) holds the sidebar; header + content sit in a raised, rounded "inset" frame (--surface, border, --shadow-md). On < 1024px the frame becomes full-bleed and the sidebar becomes an off-canvas drawer with an overlay.
- Arabic RTL first. The sidebar is on the inline-start side (right in RTL, left in LTR). Use logical CSS properties only, and mirror icons that carry direction.
Sidebar:
- Brand block with the official mark on a white plate (never recoloured), ONDA wordmark and subtitle.
- Grouped navigation with group labels. Keep the REAL nav items, routes, permissions and order from the code. Do not invent pages.
- Link states:
  - Hover: soft blue background, the icon nudges toward the text and scales slightly, the text shifts by 2px.
  - Active: --primary-soft background, --primary-text colour, plus a single 4px gradient indicator bar on the inline-start edge (border-right in RTL) that glides between active items.
  - Every link: visible focus ring and aria-current="page".
- Open/close: expanded 272px ⇄ icon rail 76px, animated. Persist the state the way the starter kit already does (cookie sidebar_state) or in localStorage. Ctrl/⌘+B toggles it. In the rail, labels hide, group labels become thin dividers, count badges become dots, and every icon gets a tooltip on hover and focus, placed on the inline-end side.
- Footer: the user button that opens the profile menu upwards.
Header (sticky, blurred background, shadow appears after scrolling):
- Sidebar toggle (aria-expanded, aria-controls, label updated), separator, translated breadcrumbs (current page with aria-current).
- Actions: appearance menu (Light/Dark/System with the current icon), language switch, notifications button with an unread count and a dropdown panel, and the user button (avatar with gradient ring and presence dot, name, role, chevron).
- Mobile (≤ 640px): hide non-essential parts, keep only the current page title, and no horizontal overflow.
Profile menu ("3D"):
- Opens with a perspective rotateX + scale + fade animation from the trigger side (from below if there is no room above, and the reverse). Items enter with a short stagger.
- A brand card on top (--brand-panel) with an avatar, name, email (LTR inside <bdi>) and a role badge. A subtle pointer tilt (±5°) with translateZ depth on the avatar and texts, only for a fine pointer and when motion is allowed.
- An inline Light/Dark/System segmented control, then Profile, Settings, Keyboard shortcuts, Help, a separator, and Log out in the danger colour. Keep the REAL logout (POST through the existing route) and the real settings/profile routes.
- Use the existing DropdownMenu primitive if there is one, so keyboard navigation (arrows, Home/End, Esc returning focus to the trigger) is native.
Accessibility & motion:
- WCAG 2.2 AA for every text/background pair in both themes, and input/control boundaries ≥ 3:1. Full keyboard support, a skip link to the main content, and focus management for the drawer (focus the active link on open, return focus to the toggle on close, Esc closes).
- Animate transform/opacity whenever possible. Everything must respect prefers-reduced-motion.

Features shown in the prototype that NEED my decision before you add them (ask, don't assume):
- Sidebar count badges (12 authors / 48 works): which backend data, and is it shared through Inertia props?
- The "المرجعية التصنيفية" sub-menu (work types / genres / rights categories): only if these pages really exist.
- The storage usage card: only if there is a real storage metric.
- The notifications panel: only if there is a notifications source (database notifications?).
- The Ctrl/⌘+K command palette: only with an existing Command component, or after asking me about a dependency.
For anything I don't approve, ship the shell without it. No fake data in production code.

When done:
1. Run npm run build and every available lint, type-check and test command, and report the real results.
2. Test the shell at 1440, 1024, 768, 390 and 320 px in light, dark, AR (RTL) and EN (LTR): collapse/expand, the drawer, tooltips, the menus and the logout.
3. List the files changed or created.
4. Make one local git commit, for example "feat(shell): redesign sidebar, header and user menu". Do NOT push.
Then stop and wait for my review.
```

### Prompt 7 — Glass layer + 3D "ONDA" wordmark (after Prompt 6 is approved)

```
The app shell from Prompt 6 is approved. Now add the "glass" layer exactly as in the updated docs/onda-redesign/dashboard/dashboard-shell.html. Read the CSS section "GLASS LAYER" and the JS section "Glass: 3D wordmark, parallax, specular sheen".

Implement:
1. Glass tokens for light, dark and system: --glass, --glass-card, --glass-strong, --glass-active, --glass-border, --glass-edge, --glass-hi, --glass-shadow, --glass-sheen, --blob-1/2/3, --wm-front, --wm-side, --wm-stroke, --wm-ring. Use the same values as the prototype. They were tuned so that muted text measures ≥ 4.5:1 on the rendered glass. Do not lower the opacity values.
2. Ambient background: three large radial-gradient "blobs" in a fixed layer behind the app, animated with transform only (no CSS filter).
3. Frosted surfaces (backdrop-filter blur 18px + saturate, translucent fill, white hairline border, inner highlight): the floating sidebar panel (10px margin, 22px radius), the main frame, the stat cards, the quick-access cards, the panels, the search buttons, the storage card, and the menus/popovers/command dialog (stronger glass).
4. Active sidebar link: a glass pill (--glass-active + blur + inner highlight + soft blue shadow), keeping the gliding gradient indicator bar on the inline-start edge.
5. Cards: a specular sheen (radial highlight) that follows the pointer, plus a hover lift.
6. A 3D "ONDA" wordmark behind the page content, as a reusable component (e.g. OndaWordmark3D.vue) rendered inside the content frame:
   - 12 stacked text layers with translateZ(-4px × i) for the extrusion; the front layer uses a gradient fill (background-clip: text) and a light stroke.
   - A slow sway animation (rotateX/rotateY, 22s), an orbiting dashed ring with a green dot, and a subtle pointer parallax (fine pointer only, rAF-lerped, stops when settled).
   - Sticky inside the frame so it stays in view while the page scrolls, anchored low, with content above it (z-index). aria-hidden, pointer-events: none, LTR, "ONDA" always in Latin.
   - Pause all its animations when the tab is hidden.
7. Fallbacks (required):
   - prefers-reduced-motion: no animation, a static wordmark.
   - prefers-reduced-transparency: solid surfaces, and hide the ambient layer and the wordmark.
   - @supports not (backdrop-filter): solid surfaces.
   Optionally, propose a user setting "Reduce visual effects" that applies the same fallback. Ask me before adding it.

Constraints: no new dependencies (pure CSS + a small composable), no backend changes, and keep the logo colours untouched.
Performance: backdrop-filter is GPU-heavy. Measure on the dashboard with Chrome DevTools (Performance panel, CPU 4× slowdown) and report the frame rate while the wordmark animates. If it drops below ~50 fps, reduce the blur radius or stop the sway animation while the user scrolls, and tell me what you changed.
Accessibility: after implementing, verify contrast on the RENDERED pixels, not on the token values, for muted text on cards, page subtitles and sidebar labels, in light and dark. Report the ratios.

When done: build, lint and test, list the changed files, make one local git commit ("feat(shell): glass surfaces and 3D ONDA wordmark"), do NOT push, and stop for review.
```

### Prompt 8 — Glass everywhere + "ONDA STORAGE" 3D stage with orbiting icons (after Prompt 7)

```
Prompt 7 is approved. Extend the glass system and upgrade the 3D background to match the updated docs/onda-redesign/dashboard/dashboard-shell.html. Read its CSS section "GLASS v2" and the JS around TOKENS / renderRows / buildFilterMenu / rowMenu.

1. Glass on every dashboard surface, through shared reusable components or classes (no copy-pasted styles):
   - Cards: stat cards, quick-access cards and panels use --glass-card. It is denser than --glass on purpose, because content moves behind it.
   - Tables: a glass panel with a toolbar header, a translucent header row, row hover and hairline separators (--glass-edge), horizontal scrolling on small screens, status badges (success / warning / neutral), and Latin names and dates wrapped in <bdi dir="ltr">.
   - Dropdowns: every DropdownMenu / Select / Popover content uses --glass-strong + blur 24px + the 3D open animation from Prompt 6. This includes the table status filter (menuitemradio) and the per-row actions menu (View, Edit, Certify, then a separator and Delete in the danger colour). Wire them to the REAL actions and routes. Delete must use the app's existing confirmation pattern.
   - Apply it to the real dashboard pages and tables that exist in the app. Don't add the prototype's sample data.
2. The 3D background becomes "ONDA STORAGE":
   - Two lines: "ONDA" (large) and "STORAGE" (0.29em, wide letter-spacing), each made of 12 stacked layers for the extrusion, swaying automatically (24s loop).
   - Two orbit rings in the horizontal plane (dashed and dotted, slowly turning in opposite directions).
   - Six 3D icon tiles orbiting the wordmark automatically (rotateY 44s with a counter-rotation so they always face the viewer). They pass in front of and behind the letters. Each tile has a stacked box-shadow thickness, a bob/tilt animation and a soft glow pulse.
   - Each icon animates on its own:
     - Upload: the arrow rises and fades.
     - Shield: the check mark draws itself.
     - Lock: the shackle lifts.
     - Database: the layers blink in sequence.
     - Sync: rotates.
     - Folder: a sheet pops out.
   - Everything is aria-hidden and pointer-events: none. It pauses when the tab is hidden, is static under prefers-reduced-motion, and is hidden under prefers-reduced-transparency.
3. Readability is mandatory: content moves behind the glass, so contrast changes over time. Measure the RENDERED contrast of muted text on cards, table header and cells, page subtitle and sidebar labels at several moments of the animation (at least 5 timestamps), in light and dark. Every value must be ≥ 4.5:1. If one fails, increase the card glass opacity or soften the wordmark. Never change --muted-foreground.
4. Performance: many animated layers sit behind backdrop-filter surfaces. Profile with Chrome DevTools (CPU 4× slowdown) and report the fps. If it drops under ~50 fps, first reduce the orbit to 4 tiles and remove the inner ring, then lower the blur radius, and tell me what you changed. Consider offering a "Reduce visual effects" user setting, but ask me first.

No new dependencies, no backend changes, and keep the logo colours untouched. When done: build, lint and test, list the changed files, make one local commit ("feat(shell): glass tables and dropdowns, ONDA STORAGE 3D stage"), do NOT push, and stop for review.
```

### Prompt 9 — "Liquid glass" dashboard v4 (replaces the visual layer of Prompts 7–8)

```
We are moving to the "liquid glass" v4 design: docs/onda-redesign/dashboard/dashboard-glass.html. Read its CSS section "LIQUID GLASS v4" and the JS section "Dashboard v4" (dashV4, drawArea, drawGauge, renderTasks, renderReview, uploads, setScene) before planning.
It is an original ONDA design. Implement it from the prototype's parameters. Do not import any third-party UI kit.

PHASE 1 — read-only: map each v4 widget to REAL data and routes in the app (Inertia props / controllers): KPIs, monthly deposits vs target, storage usage by file type, works needing review, quick deposit (upload), weekly deposits, quarterly target, today's tasks. For any widget with no data source, list it and ask me whether to build the endpoint, hide the widget or keep it as a placeholder. Never ship fake numbers. Propose the component list and the file plan, then wait for approval.

PHASE 2 — implement:
1. Glass tokens (light/dark/system), exactly as in the prototype:
   - Surface colours: --lg-a, --lg-b, --lg-strong, --lg-soft, --lg-line.
   - Light and texture: --lg-edge (a gradient border with a faint blue/green refraction fringe), --lg-inner (inner thickness light), --lg-drop, --lg-blur (30px, saturate 1.7), --noise (SVG grain).
   - Background and charts: --scene, --c1…--c5 (chart palette) and --muted-on-glass.
2. A reusable GlassCard (or a .lg utility) that renders: the noise + gradient fill, backdrop-filter, the inner shadows, and the gradient edge drawn with a ::after mask (mask-composite: exclude).
   - Use it for the sidebar panel, the floating header bar, every widget, every dropdown/popover and the command dialog.
   - The round header buttons and the search pill use the lighter variant.
3. Layout: pieces float on the scene with 18px gaps, with no slab around them. The header is a sticky floating glass bar holding the greeting and date, search, a primary "New deposit" pill, round icon buttons and the user pill. Bento grid of 12 columns, responsive at 1320, 760 and 640 px.
4. The scene: the "ONDA STORAGE" 3D stage moves to a FIXED layer behind the whole app (z-index -1) with the ambient light. Add a background picker in the appearance menu: ONDA 3D, gradient only, or the user's own photo. The photo stays local (an object URL, never uploaded) and gets a dimming overlay. Persist the choice, except the photo.
5. Widgets: SVG sparklines and charts with no new chart dependency, unless the project already has one, in which case ask me. The area chart has a hover tooltip and a dashed target line, and draws itself on load. The radial and gauge use the brand gradient, the gauge has tick marks, and the bars highlight today. Charts are dir="ltr", with Arabic month and day labels. On phones the area chart keeps a 560px minimum width, scrolls sideways and opens on the latest months.
6. CRITICAL bug to avoid (found in the prototype): any ancestor of a glass element that keeps a transform breaks backdrop-filter. This includes an entrance animation with fill-mode "both" or "forwards". Use animation-fill-mode: backwards for entrance animations, and never leave a transform on wrappers of glass cards. Also, never put a [data-page]-style attribute on <html>/<body> if click delegation uses closest('[data-page]').
7. Contrast: secondary text inside glass uses --muted-on-glass. In light mode that is #526277, a derived shade, because #64748B cannot stay ≥ 4.5:1 on translucent glass. In dark mode it stays #9BAFC3. Verify on RENDERED pixels at ≥ 3 animation timestamps, in light, dark and mobile. Every value must be ≥ 4.5:1. The prototype measured a minimum of 4.95 (light) and 5.6 (dark).
8. Fallbacks: prefers-reduced-transparency or no backdrop-filter support → solid surfaces. prefers-reduced-motion → static scene.
9. Performance: profile with CPU 4× slowdown and report the fps. If it drops under ~50, reduce the orbit tiles and the blur first, and tell me.

When done: build, lint and test, list the changed files, make one local commit ("feat(dashboard): liquid glass v4"), do NOT push, and stop for review.
```

### Prompt 10 — Glass data tables (Auteurs, Oeuvres, Référentiel)

```
Redesign the admin data tables to match docs/onda-redesign/dashboard/datatables-glass.html. Open it and read the CSS (FILTER CARD, TABLE CARD, ACTIONS column, responsive) and the JS (CONFIGS, renderPage, renderTable, checkHScroll, openMenu, confirmDelete, openSheet).
Keep the liquid-glass theme from Prompt 9. Keep ALL existing server-side behaviour: queries, filters, sorting, pagination, permissions, policies, routes and translations (FR/AR).

PHASE 1 — read-only: list the current table pages and components (Authors, Works, Référentiel and its tabs: types de déclarant, types de gestion, collèges, qualités, pièces exigées) and how they filter, sort and paginate. Server-side through Inertia query params, or client-side? List the REAL row actions and their routes and policies, and the real work statuses. Propose ONE reusable component set and the file plan, then wait for approval.

PHASE 2 — build reusable components (adapt the names to the project's conventions):
- GlassFilterCard: a SEPARATE glass card above the table, with an 18px gap. It contains:
  - The header "Filtres et recherche", a live result count ("{n} résultats sur {total}"), and a Reset button (disabled when there is nothing to reset).
  - A responsive grid of pill fields: search with a clear button, glass selects, and a date range with presets (7 jours / 30 jours / Cette année).
  - Removable active-filter chips.
  - Debounce search (~250ms). Keep the filters in the URL query string (Inertia preserveState) so they survive reloads and back/forward.
- GlassDataTable: a SEPARATE glass card. It contains:
  - A toolbar: the title plus a count badge, a quick filter where relevant (Oeuvres: "À examiner N"), a density toggle (comfortable/compact), a column-visibility menu and CSV export.
  - The table: a sticky header, sortable headers (a <button> inside <th>, aria-sort on the <th>), a row-selection checkbox column with an indeterminate select-all, a row index, and hover and selected states.
  - Search-match highlighting with <mark>.
  - A footer: "Affichage de a à b sur n", rows per page and numbered pagination with ellipsis. aria-current on the current page, and RTL-correct arrows.
  - Empty states: "no data" (keep the existing copy, e.g. the Brouillon note) and "no results" with a reset button. A skeleton loading state while an Inertia visit is in progress.
- RowActions (the actions column):
  - Buttons show an ICON + a LABEL (Voir, Modifier, Examiner, Télécharger, Retirer/Réactiver, Supprimer…), colour-coded by intent: primary = main action, warning = retire, success = restore, danger = delete. They are followed by a "⋯" menu for secondary actions.
  - Only show actions the user is allowed to do (policies). Disabled actions use aria-disabled plus a tooltip explaining why, e.g. "Utilisé par N oeuvres" for delete.
  - Progressive fit (checkHScroll), so the column never covers other cells:
    1. Secondary action labels collapse to icons.
    2. Then all labels collapse to icons.
    3. Only then does the actions column become sticky.
    Labels always stay available to screen readers and as tooltips.
  - Compact density shows icons only.
- BulkBar: a floating glass bar that appears when rows are selected. It shows the count, the bulk actions and a clear button.
- Destructive actions use a glass confirm dialog. Reversible actions (publish/unpublish, retire/restore, delete) show a toast with "Annuler" (undo) where the backend supports it. Otherwise confirm first.
- Editing in place uses a glass side sheet (drawer from the inline-end side), but only where a simple edit form already exists. Otherwise keep the existing edit page.
- Référentiel: tabs with counts, a collapsible "Ce que signifient ces indicateurs" info card, a "Publié" switch per row (role="switch") and a "Retiré" status badge, with greyed rows.
- Mobile (≤ 760px): rows become stacked glass cards with data-label captions. The primary cell is the card title and the actions sit in the card footer.
- On a photo background, the page header gets its own glass band.
- Contrast:
  - Secondary text on glass uses --muted-on-glass.
  - Text directly on the scene uses --muted-on-scene: #445468 in light mode, a derived shade.
  - Verify rendered contrast ≥ 4.5:1 in light, dark and mobile. The prototype measured a minimum of 5.0.
- Keyboard: menus support arrows and Esc, returning focus to the trigger. The sheet traps focus and closes with Esc. Every icon-only button keeps an aria-label.

Apply it to Auteurs, Oeuvres and Référentiel (all tabs), then list any other tables that could use it, but do not change them yet.
When done: build, lint and test, list the changed files, make one local commit ("feat(ui): glass data tables with separated filters and labelled actions"), do NOT push, and stop for review.
```

## 4. نصائح
- بعد كل مرحلة، جرّب الموقع بنفسك قبل الموافقة.
- للتراجع عن آخر commit مع إبقاء التعديلات في الملفات لمراجعتها:
  ```
  git reset --soft HEAD~1
  ```
- للتراجع الكامل عن تعديلات لم تُحفظ بعد في commit (انتبه: هذا يحذف تلك التعديلات نهائيًا):
  ```
  git restore .
  ```
