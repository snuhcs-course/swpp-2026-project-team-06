# Reservation price clarity

The existing product-detail staircase remains the source of scheduled period prices. Its heading identifies the reference option/weight. The shared price display now describes a valid struck-through amount as the last reservation-period price for the same option, rather than implying a historical retail price. No savings or price-difference claims are introduced.

Equal-price periods merge only across confirmed contiguous dates; known reservation gaps and overlaps stay separate. Invalid money values do not create comparisons or staircase bars, and impossible dates are omitted. Existing producer-preview fallback dates remain supported when dates are absent.

Product detail refreshes authoritative catalog data at each Korean-calendar reservation boundary and on foreground return. Expired prices, deadlines and the staircase remain hidden until refresh succeeds. Reservation is disabled, an open option sheet closes, and selected option/quantity state is retained. Existing manual retry and a ten-second automatic retry recover from failure. Home refreshes daily at Korean midnight, hides expired cards on failure and provides a price retry action. Fresh home cards do not reuse comparison enrichment from an older response.

Existing checkout conflict/reconfirmation and paid-order price snapshots are preserved. Implementation and visual evidence are reviewed before merging; Figma synchronization is tracked separately.

Browser/shared Mock uses a deliberately frozen sample calendar. It retains refresh-on-return behavior without expiring sample prices against the device's live calendar. Server-clock boundary refresh applies to the real API mode.
