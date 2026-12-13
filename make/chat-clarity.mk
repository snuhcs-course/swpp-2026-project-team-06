.PHONY: test-chat-clarity
test-chat-clarity: ## Farm-grouped inquiry and server-authoritative response notices
	node --test scripts/test-inquiry-farms.mjs scripts/test-chat-response-mode.mjs
	# Browser integration: node scripts/run-integration.mjs scripts/e2e/chat-clarity.spec.ts
