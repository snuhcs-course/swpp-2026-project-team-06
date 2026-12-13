.PHONY: test-source-capability
test-source-capability: ## Capability guard and both real-stack source modes (AC-SRC-11)
	node --test scripts/test-source-page-status.mjs
	SOURCE_ANALYSIS_ENABLED=false node scripts/run-integration.mjs scripts/e2e/source-disabled.spec.ts
	SOURCE_ANALYSIS_ENABLED=true node scripts/run-integration.mjs scripts/e2e/source-capability.spec.ts scripts/e2e/product-page-workspace.spec.ts scripts/e2e/product-edit-composer.spec.ts scripts/e2e/product-setup-save.spec.ts scripts/e2e/product-origin.spec.ts
