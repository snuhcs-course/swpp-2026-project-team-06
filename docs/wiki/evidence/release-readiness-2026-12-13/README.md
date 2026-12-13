# Release readiness evidence index

This folder contains sanitized, bounded audit metadata for the Section 4 contribution. The manifest identifies exact builds, source-file hashes, methods and limits. CSV titles are source metadata; narrative interpretation is in the English Wiki pages. No raw tester, production or AI-source data is published.

- `post-i5-pr-inventory.csv`: every first-parent merge after the I5 snapshot through the evaluated build.
- `merged-pr-inventory.csv`: wider UAT/Alpha/Beta context, with complete Git-derived path lists.
- `linear-issue-index.csv`: all issues in the explicitly bounded tracker query, including archived items. A tracker label is not a release verdict.
- `manifest.json`: checksums, query bounds and verification identities.

The report and registers explain status conflicts, duplicates, unmerged proposals, conditional skips and independent-retest gaps. A later documentation commit does not redefine the evaluated runtime.
