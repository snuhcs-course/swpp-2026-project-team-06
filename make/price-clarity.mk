.PHONY: test-price-clarity
test-price-clarity: ## Price schedule, expiry and checkout safety regressions
	node scripts/run-integration.mjs scripts/e2e/price-clarity.spec.ts scripts/e2e/checkout-stage-changed.spec.ts scripts/e2e/conversation-ui.spec.ts scripts/e2e/chat-clarity.spec.ts
