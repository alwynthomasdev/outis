# Changelog

All notable changes to Outis are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.1.1] - 2026-12-08

### Fixed

- The **Copy** button in the Text view now copies the anonymised text. It failed silently before, because the offline guard blocks the browser's clipboard permission; copying now goes through the main process. A notification and a "Copied ✓" label confirm the copy, and an error is shown if it fails.

## [1.1.0] - 2026-12-08

### Added

- Open emails in the Text view: `.eml` and Outlook `.msg` files are converted to plain text (From/To/Cc/Date/Subject, attachment names and body), so they can be anonymised like any other text. Encoded headers and bodies are decoded, HTML-only bodies are converted to text, and attachment contents are left out with a warning. The result is saved as `.txt`.
- Emails can also be chosen or dropped on the Files screen, which hands them to the Text screen. The Text screen accepts dropped files, and the Home and Text screens say which formats they take.
- Development builds show "(dev build)" next to the version in the status bar.
- Names found in a text are also found where they reappear inside file names and handles (`cv-sarah-jenkins.pdf`, `sarah_jenkins`).

## [1.0.0] - 2026-11-01

First release.

### Added

- Anonymise CSV, TSV, JSON and JSON Lines files by column or property path, with actions: fake, mask, hash, redact, fixed value, empty, scan as free text, keep.
- Suggested rules for every field, from field names and sample values.
- JSON path patterns (`**.email`, `orders[*].*.phone`).
- Recipes: save and load rule sets.
- Free-text anonymisation with rule detectors (email, UK and international phone, UK postcode, NI number, NHS number, card, IBAN, sort code, account number, IP, URL, dates, street addresses, titled names) and a bundled offline NER model (bert-base-NER) for people, places and organisations.
- Review highlights in text: click to ignore, select to mark, toggle a whole type.
- Consistent fakes from a secret key; names mapped word by word so emails and titles stay coherent; postcodes follow the fake town.
- Safe fake ranges: Ofcom drama phone numbers, reserved email domains, `QQ` NI numbers, `999` NHS numbers, documentation IP ranges.
- Editable PII library (names, towns, streets, domains, phone formats, organisations), allow and deny lists, custom regex detectors, and import/export.
- Compare views: inline, side by side, original or anonymised for tables; line-by-line diff and change list for JSON; inline diff for text.
- Offline guard: DNS block, request filter, CSP, window lock-down and worker network block, with a log and explanation in Settings.
- Optional export of the original→fake mapping, with a warning.
- Windows installer and portable build; GitHub Actions CI and tag-triggered releases.
- VS Code F5 debugging for main process, window and worker.
- App icon.

[Unreleased]: https://github.com/alwynthomasdev/outis/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/alwynthomasdev/outis/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/alwynthomasdev/outis/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/alwynthomasdev/outis/releases/tag/v1.0.0
