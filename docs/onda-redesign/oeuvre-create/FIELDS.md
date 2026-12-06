# `/author/oeuvres/create`: fields, rules and cascade

Source: code reading on 2026-11-29. Nothing here was observed in a browser.

## Files

| Role | File |
|---|---|
| Route | `routes/author.php`: `GET /author/oeuvres/create` (`oeuvres.create`), `POST /author/oeuvres` (`oeuvres.store`); middleware `auth`, `verified`, `role:author` |
| Controller | `app/Http/Controllers/Author/OeuvreController.php`: `create()`, `store()`, `classificationTree()` |
| Validation | `app/Http/Requests/Author/StoreOeuvreRequest.php` |
| Page | `resources/js/pages/author/oeuvres/Create.vue` |
| Cascade UI | `resources/js/components/oeuvre/ClassificationCascade.vue` |
| Cascade rules | `resources/js/components/oeuvre/cascade.ts` |
| Select | `resources/js/components/ui/app-combobox/AppCombobox.vue`, `searchNormalize.ts` |
| Error text | `resources/js/components/InputError.vue` |
| Strings | `resources/js/locales/{fr,ar,en}.json` (`oeuvres.create.*`, `oeuvres.classification.*`, `ui.combobox.*`) |

The form has **four selects and no other input**. There is no title, description or file field.

## Fields

Labels are the card headings (`<h3>`); there is no `<label>` element. "Required" is enforced by the disabled submit button and by the server. No select carries `required` or `aria-required`.

| # | Key | Label FR / AR / EN | Shown when | Required |
|---|---|---|---|---|
| 1 | `register_type_id` | Type de déclarant / نوع المصرِّح / Declarant type | always | yes |
| 2 | `type_gestion_id` | Type de gestion / نوع الإدارة / Management type | chosen type has at least one active gestion (Auteur in seeded data) | yes when shown; **prohibited** otherwise |
| 3 | `register_type_college_id` | Collège / الكلية / College | type chosen, and gestion chosen if shown | yes |
| 4 | `register_type_member_id` | Qualité / الصفة / Capacity | college chosen | yes |

Step numbers are 1-2-3-4 for a type with a gestion and 1-2-3 otherwise.

| Key | Placeholder (FR) | Search placeholder (FR) | Hint (FR) |
|---|---|---|---|
| `register_type_id` | Choisissez un type de déclarant | Rechercher un type de déclarant... | Sélectionnez la catégorie légale sous laquelle vous déposez votre oeuvre. |
| `type_gestion_id` | Choisissez un type de gestion | Rechercher un mode de gestion... | Déterminez le mode d'administration et de gestion des droits patrimoniaux. |
| `register_type_college_id` | Choisissez un collège | Rechercher un collège ou code (ex. Musique, Dramatique...)... | Choisissez la discipline artistique ou le domaine spécifique de l'oeuvre. |
| `register_type_member_id` | Choisissez une qualité | Rechercher une qualité (Auteur, Compositeur, Adaptateur...)... | Précisez votre qualité d'intervention sur l'oeuvre (Auteur, Compositeur, etc.). |

## Validation (server)

`authorize()` returns `true`; the route middleware is the gate.

| Field | Rules | Message keys (`oeuvres.classification.errors.*`) |
|---|---|---|
| `register_type_id` | `bail, required, integer, exists(register_types)` active and not deleted | `typeRequired`, `typeInvalid` |
| `type_gestion_id` | `bail, prohibitedIf(no gestions), requiredIf(gestions), nullable, integer, exists(type_gestions)` active and not deleted | `gestionNotAllowed`, `gestionRequired`, `gestionInvalid` |
| `register_type_college_id` | `bail, required, integer, exists(register_type_colleges)` active and not deleted | `collegeRequired`, `collegeInvalid` |
| `register_type_member_id` | `bail, required, integer, exists(register_type_members)` active and not deleted | `memberRequired`, `memberInvalid` |

Cross-field checks (`after()`, run only if the four rules above pass):

| Check | Field | Message |
|---|---|---|
| college belongs to the type | college | `collegeWrongType` |
| college is not `REFERENTIEL_HORS_ADHESION` | college | `collegeNotDepositable` |
| college not `is_disabled` | college | `collegeUnavailable` |
| gestion belongs to the type | gestion | `gestionWrongType` |
| college belongs to the gestion | college | `collegeWrongGestion` |
| type without gestion: college has no gestion | college | `collegeWrongGestion` |
| member belongs to the college | member | `memberWrongCollege` |
| member `available_in_registration` and not `is_disabled` | member | `memberUnavailable` |

Not checked: the declarant type's own `is_disabled` flag.

Client rule (`isSelectionComplete`): every level chosen, each inside its parent, type and college not disabled. It enables the submit button. There is no client-side error message.

On success `store()` creates a `draft` oeuvre owned by the user (the four ids plus `code_college_snapshot`) and redirects to `oeuvres.show`.

## Where options come from

All options arrive in one Inertia prop, `classification`, built by `classificationTree()`. There is no request per select and therefore no loading state.

| Select | Source and filter | Order | Disabled in UI |
|---|---|---|---|
| Type | `register_types` with status active | `id` | `is_disabled` |
| Gestion | the type's `type_gestions` with status active | `type_gestion` | never |
| Collège | status active, code other than `REFERENTIEL_HORS_ADHESION`; for a type with gestions only those under an active gestion, then filtered client-side by the chosen one; otherwise only colleges with no gestion | `id` | `is_disabled` |
| Qualité | the college's members, status active and `available_in_registration` | `id` | never (`is_disabled` is not sent to the page) |

Names are `name_global`: the column for the current locale when filled, otherwise `name`. A client-side language change reloads only `classification`.

Option extras: type badge hard-coded `'4 étapes'` / `'3 étapes'`; college badge is `code_college`; each list has one fixed icon. Search matches label, badge, `searchTerms` and the numeric id; it folds case, French accents and Arabic letter variants.

## Cascade logic (`cascade.ts`)

| Action | Effect |
|---|---|
| Change type | clears gestion, collège, qualité |
| Change gestion | clears collège, qualité |
| Change collège | clears qualité |
| Re-pick the same value | no change |
| Clear a select (×) | sets it to `null`, same resets |
| Submit | `type_gestion_id` is sent only for a type with a gestion |

## Page state besides the fields

| Element | Logic |
|---|---|
| "x / n étapes" | count of chosen levels; n is 4 only after a type with a gestion is chosen, else 3 |
| Percentage and bar | rounded `x / n` |
| "En cours" / "Prêt pour le dépôt", "En attente" / "Complet" | from `isSelectionComplete` |
| Summary card | repeats each chosen name; gestion row only when applicable |
| Submit button | disabled while incomplete or processing; spinner and "Création…" while processing |

## Current local data (read with `tinker`, 2026-11-29, before Auteur is reactivated)

- **Auteur** (id 1) had status **inactive**, so it was not offered. Its gestions: Gestion collective, Gestion individuelle, Simple protection (each also has Arabic and English names).
- Editeur: 1 college, 3 qualités.
- Artiste-interprète: 4 colleges with 5, 4, 5 and 21 qualités.
- Producteur: 2 colleges with 3 and 2 qualités.
- No `name_ar` or `name_en` on these active types and colleges (member translations not checked).
