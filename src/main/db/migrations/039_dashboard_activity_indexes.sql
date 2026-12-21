-- Migration 039: Indexes for dashboard recent-activity lookups.
-- INTENT: Each recent-activity source selects its newest 10 rows by created_at DESC;
--         these indexes let SQLite satisfy that branch with an index scan instead of a
--         full table scan plus sort.

CREATE INDEX IF NOT EXISTS idx_payments_created_at ON payments(created_at);
CREATE INDEX IF NOT EXISTS idx_expenses_created_at ON expenses(created_at);
CREATE INDEX IF NOT EXISTS idx_contracts_created_at ON contracts(created_at);
CREATE INDEX IF NOT EXISTS idx_properties_created_at ON properties(created_at);
CREATE INDEX IF NOT EXISTS idx_tenants_created_at ON tenants(created_at);
