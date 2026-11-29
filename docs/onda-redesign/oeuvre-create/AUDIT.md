# UI/UX audit: `/author/oeuvres/create`

> **Status: DRAFT, code review only.** No authenticated browser run has happened yet, so there are no screenshots. Contrast, spacing, focus appearance, RTL layout and mobile behaviour are **not assessed**; see "Still to verify".

Severity: **High** blocks or misleads the user, **Medium** causes friction or an accessibility gap, **Low** is polish. Field spec: [FIELDS.md](FIELDS.md).

## Test environment note

On 2026-11-29 the local database had the declarant type **Auteur** set to inactive, so select 1 did not offer it and the 4-step path could not be reached. The page behaves as coded (`->active()`). It must be reactivated before the browser run.

## Findings established from code or local data

| # | Sev. | Area | Problem | Evidence |
|---|---|---|---|---|
| C2 | High (latent) | Options / errors | A member with `is_disabled` would be offered as selectable: the flag is not sent to the page, but the server rejects it (`memberUnavailable`), so the user would fail only at submit. No member offered in the local data is disabled. | `classificationTree()` members map; `cascade.ts` `MemberOption`; `StoreOeuvreRequest.php:171` |
| C3 | Medium | Copy | The summary says the path "can no longer be changed once files are deposited", implying it can be changed before. No author route updates a draft's classification. | `Create.vue` `summaryHint`; `route:list --path=author/oeuvres` has no PUT/PATCH |
| C4 | Medium | Accessibility | No `<label>`: the `<h3>` is not linked to its select, so the control's name comes only from its placeholder or value. Hints are not linked either. | `ClassificationCascade.vue`; `describedby` never passed |
| C5 | Medium | Errors | `invalid` and `describedby` are never passed to the select: no error border, no `aria-invalid`, message not associated. `InputError` has no `role="alert"`. | `ClassificationCascade.vue`, `InputError.vue` |
| C6 | Medium | Errors | Nothing clears a server error when the field changes, and nothing moves focus or scroll to the first error. The submit button sits in another card. | `Create.vue` `submit()` |
| C7 | Medium | Errors | No handler for a network failure or a 500 on submit in this page. (Global handling not yet observed.) | `Create.vue` |
| C8 | Medium | Empty states | No dedicated state for no types, a gestion with no college, or a college with no member. The list shows the generic "Aucun résultat trouvé", and such a college stays selectable. | `AppCombobox.vue`; `classificationTree()` does not drop empty branches |
| C9 | Medium | i18n | The type badge is hard-coded French ("4 étapes", "3 étapes") in Arabic and English. | `ClassificationCascade.vue` `typeOptions` |
| C10 | Medium | i18n | The active declarant types and colleges have no Arabic or English names, so French names show in those UIs. | local data; `RegisterType::nameGlobal` |
| C11 | Medium | Copy | Hints are the same for every type: "discipline artistique" and "(Auteur, Compositeur, etc.)" also appear for Editeur and Producteur. | `fr.json` `collegeHint`, `memberHint`, `searchMember` |
| C12 | Medium | Hierarchy | Progress is stated several times (count, percentage, bar, per-card "n/N", check marks) and each choice is repeated in the select, the card chip and the summary. | `Create.vue`, `ClassificationCascade.vue` |
| C13 | Medium | Hierarchy | The total reads 3 before any choice and changes to 4 after Auteur. | `totalSteps` |
| C14 | Medium | Feedback | Submit is disabled without saying which field is missing. "En attente" can read as waiting for ONDA rather than for the user. | `Create.vue` |
| C15 | Low | Flow | No title is asked on this page and no author route that sets one was found, although the request class says it is collected later. | `StoreOeuvreRequest` docblock; `route:list` |
| C16 | Low | Accessibility | The progress bar has no `role="progressbar"` or accessible value. | `Create.vue` |
| C17 | Low | Selects | The search box shows even for one to three options (`searchThreshold` 0). | `AppCombobox.vue` |
| C18 | Low | Selects | Search also matches the hidden database id, so typing a digit returns unrelated rows. | `AppCombobox.vue` `filtered` |
| C19 | Low | Mobile | The chosen-value chip on each card is hidden below `sm` (harmless duplicate there, but layouts differ). | `hidden … sm:inline-flex` |
| C20 | Low | Typography | Much secondary text is 10–11px. | `text-[10px]`, `text-[11px]` |
| C21 | Low | Copy (AR) | Register is mixed: titles and placeholders use the plural (اختاروا), hints the singular (اختر). | `ar.json` |
| C22 | Low | RTL | The progress gradient is `to-r` with no RTL variant. | `Create.vue` |
| C23 | Low | Copy | Legal guarantee and "certified SHA-256 fingerprint" claims appear before any file exists. Needs owner confirmation. | `guaranteeBody`, `encryptionNote` |

### Not a UI item, noted while reading

- `StoreOeuvreRequest` does not check the declarant type's `is_disabled`; the page blocks it, a crafted request would not be rejected on that ground. Not tested at runtime.

## Differences from the task description

- Non-Auteur types do not reveal two *different* selects. They reveal the same **Collège** and **Qualité** fields as Auteur, with other options; Auteur adds **Type de gestion** between type and collège.

## Still to verify in the browser

Every path; light and dark at 1440px and 390px; contrast; focus visibility and order; focus after selection and clearing; spacing and alignment; truncation; RTL mirroring; menu placement and touch targets on mobile; whether the next step and submit button are in view; submitting, error and empty states.
