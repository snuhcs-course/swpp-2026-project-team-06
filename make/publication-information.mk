.PHONY: test-publication-information
test-publication-information: ## Publication API, Mock and both browser modes (AC-04-10~15 FB-06)
	@$(LOCAL_DB_ONLY)
	node_modules/.bin/tsc -p scripts/mock-tsconfig.json
	node --test scripts/test-publication-information.mjs scripts/test-capacity.mjs
	$(SERVER) uv run pytest tests/test_publication_information.py tests/test_catalog.py tests/test_product_draft.py tests/test_source_sale.py tests/test_product_setup.py tests/test_story_design.py tests/test_admin_product_page.py tests/test_source_page_migration.py tests/test_source_integration.py tests/test_source_analysis.py tests/test_order_chat_migration.py tests/test_room_reads_replies.py
	FARMCLUB_INTEGRATION_API=1 SOURCE_ANALYSIS_ENABLED=false node scripts/run-integration.mjs scripts/e2e/publication-information.spec.ts scripts/e2e/source-disabled.spec.ts
	FARMCLUB_INTEGRATION_API=1 SOURCE_ANALYSIS_ENABLED=true node scripts/run-integration.mjs scripts/e2e/publication-information.spec.ts scripts/e2e/source-capability.spec.ts scripts/e2e/product-page-workspace.spec.ts scripts/e2e/product-edit-composer.spec.ts scripts/e2e/product-setup-save.spec.ts scripts/e2e/product-origin.spec.ts scripts/e2e/source-combined-setup.spec.ts scripts/e2e/page-editor-unified.spec.ts scripts/e2e/presale-sell-entry.spec.ts
