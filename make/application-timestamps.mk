.PHONY: test-application-timestamps
test-application-timestamps: ## Application UTC response and account/admin regression (AC-01-3/7)
	@$(LOCAL_DB_ONLY)
	$(SERVER) uv run pytest tests/test_application_timestamps.py tests/test_accounts.py tests/test_admin.py
	SOURCE_ANALYSIS_ENABLED=true node scripts/run-integration.mjs scripts/e2e/discovery-and-gates.spec.ts scripts/e2e/password-login.spec.ts scripts/e2e/producer-and-privacy.spec.ts
