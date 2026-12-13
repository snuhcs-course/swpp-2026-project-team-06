# Consumer chat clarity

The product inquiry chooser groups followed farms by canonical farm ID, with one heading and distinct product choices beneath it. Choosing a product retains existing AI product context and the server-unique consumer/farm conversation. Follow pages and product records are deduplicated; detail reads are bounded to five. Full failures, partial failures, and empty states are distinct and retryable. Session changes invalidate old results and navigation.

Private farm chats show a response-mode explanation below the header before the first message and during conversation. Only effective farmReply.mode is authoritative. Missing mode or failed head refresh produces a neutral retry state and hides the AI badge. Late head responses and older history pages cannot override the latest mode. Drafts, historical AI labels, handoff status, and order context remain unchanged. News rooms and operator support do not receive this private farm notice.

The user requested implementation and testing before final PR confirmation. The design proposal and before/after captures are included; final visual approval and Figma synchronization remain pending. Test results are recorded in task files; no production deployment is claimed.
