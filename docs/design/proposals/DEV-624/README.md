# Reservation price clarity proposal

Status: implementation and tests authorized; final visual confirmation will be requested with the PR.

- Keep the current price staircase and its labelled option/weight basis.
- Explain each strikethrough comparison as the last reservation-period price, consistently on cards, farm shelves, preview and product detail. Keep current prices prominent and avoid savings claims.
- A reservation gap remains a separate price period; show its actual start/end dates rather than extending the current-price deadline through the gap.
- If a boundary is reached, refresh authoritative pricing before allowing reservation. On refresh failure, preserve product content and provide retry while disabling reservation and hiding stale price claims.
- Use existing typography, spacing and color tokens; no contrast-token changes in this task.
- Capture the unchanged screens before implementation, then compare at 320/360/390/430 widths. Final design approval and Figma synchronization remain pending the PR review.
