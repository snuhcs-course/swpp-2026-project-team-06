# Source-disabled fallback

The producer product list reads the existing source-analysis config before each page-status refresh (AC-SRC-11). Only an explicit enabled response permits workspace traffic. Disabled mode clears optional generation markers and preserves manual creation/editing. An unreadable config makes no workspace request; polling retries while the independently loaded product list remains usable. Leaving a screen or changing accounts suppresses late results and prevents a workspace request after a pending config completes. Mock mode skips source workspaces. No server gate, UI copy, or existing fallback assertion changes.

Regression coverage runs the unchanged disabled-server manual creation/edit tests and enabled-server marker, capability transition and config-recovery checks on fresh local stacks.
