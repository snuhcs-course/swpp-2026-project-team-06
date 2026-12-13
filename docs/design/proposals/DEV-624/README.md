# Reservation price clarity proposal

Status: implementation and tests authorized; final visual confirmation will be requested with the PR.

- Keep the current price staircase and its labelled option/weight basis.
- Explain each strikethrough comparison as the last reservation-period price, consistently on cards, farm shelves, preview and product detail. Keep current prices prominent and avoid savings claims.
- A reservation gap remains a separate price period; show its actual start/end dates rather than extending the current-price deadline through the gap.
- If a boundary is reached, refresh authoritative pricing before allowing reservation. On refresh failure, preserve product content and provide retry while disabling reservation and hiding stale price claims.
- Use existing typography, spacing and color tokens; no contrast-token changes in this task.
- Capture the unchanged screens before implementation, then compare at 320/360/390/430 widths. Final design approval and Figma synchronization remain pending the PR review.

Home also refreshes at Korean midnight. Expired price cards use the existing loading state and retry; newly fetched cards do not reuse previous comparison enrichment.

## Evidence and validation

| View | Before | After |
| --- | --- | --- |
| Product detail, 320 | [Before](before-detail-320.png) | [After](after-detail-320.png) |
| Product detail, 390 | [Before](before-detail-390.png) | [After](after-detail-390.png) |
| Home, 320 | [Before](before-home-320.png) | [After](after-home-320.png) |
| Home, 390 | [Before](before-home-390.png) | [After](after-home-390.png) |

Before captures use the original shared price components; after captures use the implementation. Screenshots use the isolated seeded local stack. Browser checks also cover 360 and 430 widths, with no horizontal overflow.

Baseline: 869 app tests passed, one existing skip; 18 existing browser checks passed. Three deliberate behavior reproductions failed before the fixes. First implementation: 877 app tests passed, one existing skip; 113 catalog/order API tests passed; 8 focused browser checks passed, then the expanded 9-check run passed. An initial TypeScript accessibility-role mismatch was corrected; subsequent checks passed. Final back-to-back integration results will be recorded below.

Pending: final user visual confirmation and Figma v6 follow-up. No production data was changed during local testing.

The first combined integration attempt passed 39 checks but failed during browser teardown because a catalog interception was still reading its response. Added explicit interception cleanup that waits for in-flight handlers, plus confirmation that fresh comparison enrichment finishes. No production assertion or existing test was removed. Both final runs are restarted after this correction.

## Final local result
- Complete app contracts: 899 passed, one existing skip.
- Focused schedule/boundary contracts: 22 passed.
- Catalog/order API regression suite: 113 passed.
- All workspace type checks and both web exports passed.
- Combined pricing, checkout, product/news and merged chat journeys: 40 passed, then 40 passed on a separate fresh-seed local stack. Zero retries in both final runs.
- AI first review found no remaining must findings. Local visuals inspected at 320/390; browser layout checks also cover 360/430.
- Design proposal and these captures await the user's final review in PR #1124. Figma synchronization is not complete.

Final compatibility review found that browser/shared Mock freezes its catalog calendar independently of the wall clock. Live date expiry is disabled for that fixed-date demo mode; real API mode keeps server-clock boundary refresh. Validation is repeated after this correction.

The exported-demo smoke check initially selected both the account-login and ID-login buttons; using the explicit selected-account button resolved that test-selector ambiguity.

Post-compatibility-fix verification: 899 app tests passed (1 existing skip), 22 focused tests passed, the exported-demo browser smoke check passed (1), types/both exports passed, and the fresh-stack integration sequence passed 40 then 40 again. These are the final local results.
