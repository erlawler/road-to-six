ALTER TABLE ai_monthly_budget ADD COLUMN usage_micros INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ai_monthly_budget ADD COLUMN rate_adjustment_micros INTEGER NOT NULL DEFAULT 0;
