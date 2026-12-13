.PHONY: test-price-clarity
test-price-clarity: ## Price schedule, expiry and checkout safety regressions
	node scripts/run-integration.mjs scripts/e2e/price-clarity.spec.ts scripts/e2e/checkout-stage-changed.spec.ts scripts/e2e/conversation-ui.spec.ts scripts/e2e/chat-clarity.spec.ts

.PHONY: test-price-demo
test-price-demo: ## Exported fixed-calendar browser demo pricing compatibility
	npm run build:web
	node --test scripts/price-demo-smoke.mjs
