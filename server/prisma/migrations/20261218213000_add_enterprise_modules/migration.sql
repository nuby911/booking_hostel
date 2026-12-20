-- ==================== ALTER EXISTING TABLES ====================

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "deactivated_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "deactivated_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "email_verified" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "locked_until" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "two_factor_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "anonymized_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "consent_version" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "consent_accepted_at" TIMESTAMP(3);

ALTER TABLE "rooms"
  ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);

ALTER TABLE "room_images"
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "file_size" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "facilities"
  ADD COLUMN IF NOT EXISTS "parent_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);

ALTER TABLE "facilities" DROP CONSTRAINT IF EXISTS "facilities_parent_id_fkey";
ALTER TABLE "facilities" ADD CONSTRAINT "facilities_parent_id_fkey"
  FOREIGN KEY ("parent_id") REFERENCES "facilities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ==================== ENTERPRISE EXTENSION TABLES ====================

CREATE TABLE IF NOT EXISTS "user_sessions" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "jti" VARCHAR(64) NOT NULL UNIQUE,
  "device_name" VARCHAR(120) NOT NULL DEFAULT 'Browser',
  "ip_address" VARCHAR(64),
  "user_agent" VARCHAR(255),
  "is_trusted" BOOLEAN NOT NULL DEFAULT true,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "user_sessions_user_id_revoked_at_idx" ON "user_sessions"("user_id", "revoked_at");

CREATE TABLE IF NOT EXISTS "login_histories" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "email" VARCHAR(120) NOT NULL,
  "ip_address" VARCHAR(64),
  "user_agent" VARCHAR(255),
  "success" BOOLEAN NOT NULL,
  "reason" VARCHAR(120),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "login_histories_user_id_created_at_idx" ON "login_histories"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "login_histories_email_created_at_idx" ON "login_histories"("email", "created_at");

CREATE TABLE IF NOT EXISTS "external_identities" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "provider" VARCHAR(30) NOT NULL,
  "provider_user_id" VARCHAR(120) NOT NULL,
  "email" VARCHAR(120) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("provider", "provider_user_id")
);
CREATE INDEX IF NOT EXISTS "external_identities_user_id_idx" ON "external_identities"("user_id");

CREATE TABLE IF NOT EXISTS "verification_tokens" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "type" VARCHAR(30) NOT NULL,
  "token_hash" VARCHAR(64) NOT NULL UNIQUE,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "verification_tokens_user_id_type_used_at_idx" ON "verification_tokens"("user_id", "type", "used_at");

CREATE TABLE IF NOT EXISTS "roles" (
  "id" SERIAL PRIMARY KEY,
  "code" VARCHAR(50) NOT NULL UNIQUE,
  "name" VARCHAR(80) NOT NULL,
  "description" TEXT,
  "parent_role_id" INTEGER REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "permissions" (
  "id" SERIAL PRIMARY KEY,
  "code" VARCHAR(80) NOT NULL UNIQUE,
  "module" VARCHAR(50) NOT NULL,
  "action" VARCHAR(50) NOT NULL,
  "description" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "role_permissions" (
  "id" SERIAL PRIMARY KEY,
  "role_id" INTEGER NOT NULL REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "permission_id" INTEGER NOT NULL REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE ("role_id", "permission_id")
);

CREATE TABLE IF NOT EXISTS "user_roles" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "role_id" INTEGER NOT NULL REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "granted_by_id" INTEGER,
  "expires_at" TIMESTAMP(3),
  "reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "user_roles_user_id_expires_at_idx" ON "user_roles"("user_id", "expires_at");

CREATE TABLE IF NOT EXISTS "access_change_requests" (
  "id" SERIAL PRIMARY KEY,
  "target_user_id" INTEGER NOT NULL,
  "role_code" VARCHAR(50) NOT NULL,
  "action" VARCHAR(20) NOT NULL DEFAULT 'grant',
  "requested_by_id" INTEGER NOT NULL,
  "approved_by_id" INTEGER,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "reason" TEXT NOT NULL,
  "decision_note" TEXT,
  "decided_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "access_change_requests_status_created_at_idx" ON "access_change_requests"("status", "created_at");

CREATE TABLE IF NOT EXISTS "master_versions" (
  "id" SERIAL PRIMARY KEY,
  "entity_type" VARCHAR(40) NOT NULL,
  "entity_id" INTEGER NOT NULL,
  "changed_by_id" INTEGER,
  "previous_json" JSONB NOT NULL,
  "new_json" JSONB NOT NULL,
  "reason" VARCHAR(200),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "master_versions_entity_type_entity_id_created_at_idx" ON "master_versions"("entity_type", "entity_id", "created_at");

CREATE TABLE IF NOT EXISTS "privacy_consents" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL,
  "policy_version" VARCHAR(30) NOT NULL,
  "accepted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "privacy_consents_user_id_accepted_at_idx" ON "privacy_consents"("user_id", "accepted_at");

CREATE TABLE IF NOT EXISTS "data_deletion_requests" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL,
  "reason" TEXT,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "scheduled_for" TIMESTAMP(3) NOT NULL,
  "processed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "data_deletion_requests_user_id_status_idx" ON "data_deletion_requests"("user_id", "status");

CREATE TABLE IF NOT EXISTS "promos" (
  "id" SERIAL PRIMARY KEY,
  "code" VARCHAR(40) NOT NULL UNIQUE,
  "name" VARCHAR(120) NOT NULL,
  "discount_type" VARCHAR(20) NOT NULL DEFAULT 'percent',
  "discount_value" DECIMAL(12,2) NOT NULL,
  "max_uses" INTEGER NOT NULL DEFAULT 100,
  "used_count" INTEGER NOT NULL DEFAULT 0,
  "min_nights" INTEGER NOT NULL DEFAULT 1,
  "valid_from" TIMESTAMP(3) NOT NULL,
  "valid_until" TIMESTAMP(3) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "reservations"
  ADD COLUMN IF NOT EXISTS "promo_id" INTEGER REFERENCES "promos"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN IF NOT EXISTS "discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "identity_encrypted" TEXT,
  ADD COLUMN IF NOT EXISTS "idempotency_key" VARCHAR(80);

CREATE TABLE IF NOT EXISTS "idempotency_keys" (
  "id" SERIAL PRIMARY KEY,
  "key" VARCHAR(100) NOT NULL UNIQUE,
  "user_id" INTEGER NOT NULL,
  "endpoint" VARCHAR(120) NOT NULL,
  "response_code" INTEGER NOT NULL,
  "response_json" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL
);

CREATE TABLE IF NOT EXISTS "reservation_attachments" (
  "id" SERIAL PRIMARY KEY,
  "reservation_id" INTEGER NOT NULL REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "file_name" VARCHAR(160) NOT NULL,
  "mime_type" VARCHAR(60) NOT NULL,
  "file_size" INTEGER NOT NULL,
  "file_url" TEXT NOT NULL,
  "storage_path" VARCHAR(255),
  "uploaded_by_id" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "reservation_attachments_reservation_id_idx" ON "reservation_attachments"("reservation_id");

CREATE TABLE IF NOT EXISTS "reservation_approvals" (
  "id" SERIAL PRIMARY KEY,
  "reservation_id" INTEGER NOT NULL REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "action_type" VARCHAR(40) NOT NULL,
  "requested_by_id" INTEGER NOT NULL,
  "approved_by_id" INTEGER,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "reason" TEXT NOT NULL,
  "decision_note" TEXT,
  "decided_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "reservation_approvals_reservation_id_status_idx" ON "reservation_approvals"("reservation_id", "status");

CREATE TABLE IF NOT EXISTS "reservation_comments" (
  "id" SERIAL PRIMARY KEY,
  "reservation_id" INTEGER NOT NULL REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" INTEGER NOT NULL,
  "message" TEXT NOT NULL,
  "mentions_json" JSONB,
  "deleted_at" TIMESTAMP(3),
  "deleted_by_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "reservation_comments_reservation_id_created_at_idx" ON "reservation_comments"("reservation_id", "created_at");

CREATE TABLE IF NOT EXISTS "closed_periods" (
  "id" SERIAL PRIMARY KEY,
  "period_month" VARCHAR(7) NOT NULL UNIQUE,
  "is_locked" BOOLEAN NOT NULL DEFAULT true,
  "closed_by_id" INTEGER NOT NULL,
  "closed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reopened_by_id" INTEGER,
  "reopened_at" TIMESTAMP(3),
  "reopen_reason" TEXT
);

CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" SERIAL PRIMARY KEY,
  "actor_id" INTEGER,
  "table_name" VARCHAR(60) NOT NULL,
  "record_id" VARCHAR(60) NOT NULL,
  "action" VARCHAR(20) NOT NULL,
  "old_data" JSONB,
  "new_data" JSONB,
  "prev_hash" VARCHAR(64) NOT NULL,
  "entry_hash" VARCHAR(64) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "audit_logs_table_name_record_id_created_at_idx" ON "audit_logs"("table_name", "record_id", "created_at");
CREATE INDEX IF NOT EXISTS "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at");

CREATE TABLE IF NOT EXISTS "activity_logs" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER,
  "action" VARCHAR(80) NOT NULL,
  "path" VARCHAR(180) NOT NULL,
  "method" VARCHAR(12) NOT NULL,
  "ip_address" VARCHAR(64),
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "activity_logs_user_id_created_at_idx" ON "activity_logs"("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "error_logs" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER,
  "path" VARCHAR(180) NOT NULL,
  "method" VARCHAR(12) NOT NULL,
  "status_code" INTEGER NOT NULL,
  "message" TEXT NOT NULL,
  "stack" TEXT,
  "context" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "error_logs_status_code_created_at_idx" ON "error_logs"("status_code", "created_at");

CREATE TABLE IF NOT EXISTS "daily_revenue_summaries" (
  "id" SERIAL PRIMARY KEY,
  "summary_date" DATE NOT NULL UNIQUE,
  "paid_count" INTEGER NOT NULL DEFAULT 0,
  "total_revenue" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "occupied_nights" INTEGER NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "ai_logs" (
  "id" SERIAL PRIMARY KEY,
  "session_id" INTEGER,
  "user_id" INTEGER,
  "model" VARCHAR(60) NOT NULL,
  "prompt_masked" TEXT NOT NULL,
  "tools_called" JSONB,
  "status" VARCHAR(20) NOT NULL,
  "error_message" TEXT,
  "latency_ms" INTEGER NOT NULL DEFAULT 0,
  "estimated_cost_usd" DECIMAL(10,6) NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ai_logs_user_id_created_at_idx" ON "ai_logs"("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "ai_quotas" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "daily_limit" INTEGER NOT NULL DEFAULT 30,
  "used_today" INTEGER NOT NULL DEFAULT 0,
  "last_reset_date" DATE NOT NULL DEFAULT CURRENT_DATE,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "report_summaries" (
  "id" SERIAL PRIMARY KEY,
  "period_key" VARCHAR(40) NOT NULL UNIQUE,
  "data_hash" VARCHAR(64) NOT NULL,
  "summary_text" TEXT NOT NULL,
  "flagged_inaccurate" BOOLEAN NOT NULL DEFAULT false,
  "flag_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "api_keys" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" VARCHAR(80) NOT NULL,
  "key_prefix" VARCHAR(20) NOT NULL,
  "key_hash" VARCHAR(64) NOT NULL UNIQUE,
  "revoked_at" TIMESTAMP(3),
  "last_used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "api_keys_user_id_idx" ON "api_keys"("user_id");

CREATE TABLE IF NOT EXISTS "outbound_webhooks" (
  "id" SERIAL PRIMARY KEY,
  "target_url" TEXT NOT NULL,
  "event" VARCHAR(60) NOT NULL,
  "secret" VARCHAR(120) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "webhook_deliveries" (
  "id" SERIAL PRIMARY KEY,
  "webhook_id" INTEGER NOT NULL REFERENCES "outbound_webhooks"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "event" VARCHAR(60) NOT NULL,
  "payload" JSONB NOT NULL,
  "signature" VARCHAR(128) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "next_retry_at" TIMESTAMP(3),
  "last_error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "webhook_deliveries_webhook_id_status_idx" ON "webhook_deliveries"("webhook_id", "status");

CREATE TABLE IF NOT EXISTS "email_queue" (
  "id" SERIAL PRIMARY KEY,
  "recipient" VARCHAR(120) NOT NULL,
  "subject" VARCHAR(200) NOT NULL,
  "html_body" TEXT NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "dedup_key" VARCHAR(120) NOT NULL UNIQUE,
  "error_message" TEXT,
  "sent_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "email_queue_status_created_at_idx" ON "email_queue"("status", "created_at");

CREATE TABLE IF NOT EXISTS "background_jobs" (
  "id" SERIAL PRIMARY KEY,
  "job_type" VARCHAR(60) NOT NULL,
  "payload" JSONB NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'queued',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "result_json" JSONB,
  "error_message" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "background_jobs_status_created_at_idx" ON "background_jobs"("status", "created_at");

CREATE TABLE IF NOT EXISTS "notifications" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "category" VARCHAR(40) NOT NULL DEFAULT 'sistem',
  "title" VARCHAR(120) NOT NULL,
  "message" TEXT NOT NULL,
  "is_read" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at");

CREATE TABLE IF NOT EXISTS "notification_preferences" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "enable_booking" BOOLEAN NOT NULL DEFAULT true,
  "enable_security" BOOLEAN NOT NULL DEFAULT true,
  "enable_promo" BOOLEAN NOT NULL DEFAULT true,
  "enable_report" BOOLEAN NOT NULL DEFAULT false,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ==================== DATABASE FUNCTIONS, CONSTRAINTS & TRIGGERS ====================

CREATE OR REPLACE FUNCTION fn_validate_booking_code(p_code TEXT)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN p_code ~ '^HST-[0-9]{8}-[A-Z0-9]{4,8}$';
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION fn_validate_identity_number(p_id TEXT)
RETURNS BOOLEAN AS $$
BEGIN
  IF p_id IS NULL THEN RETURN TRUE; END IF;
  RETURN p_id ~ '^[A-Za-z0-9]{6,25}$';
END;
$$ LANGUAGE plpgsql IMMUTABLE;

ALTER TABLE "rooms" DROP CONSTRAINT IF EXISTS "chk_rooms_capacity_positive";
ALTER TABLE "rooms" ADD CONSTRAINT "chk_rooms_capacity_positive" CHECK ("capacity" > 0 AND "capacity" <= 20);
ALTER TABLE "rooms" DROP CONSTRAINT IF EXISTS "chk_rooms_price_positive";
ALTER TABLE "rooms" ADD CONSTRAINT "chk_rooms_price_positive" CHECK ("price_per_night" >= 0);
ALTER TABLE "reviews" DROP CONSTRAINT IF EXISTS "chk_reviews_rating_range";
ALTER TABLE "reviews" ADD CONSTRAINT "chk_reviews_rating_range" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "promos" DROP CONSTRAINT IF EXISTS "chk_promos_value_positive";
ALTER TABLE "promos" ADD CONSTRAINT "chk_promos_value_positive" CHECK ("discount_value" > 0 AND "used_count" >= 0 AND "max_uses" > 0);
ALTER TABLE "reservations" DROP CONSTRAINT IF EXISTS "chk_reservations_dates_valid";
ALTER TABLE "reservations" ADD CONSTRAINT "chk_reservations_dates_valid" CHECK ("check_out" > "check_in" AND "total_nights" > 0);

-- Append-only hash-chained SQL trigger for DB-level auditability
CREATE OR REPLACE FUNCTION fn_audit_row_change()
RETURNS TRIGGER AS $$
DECLARE
  v_prev_hash TEXT;
  v_record_id TEXT;
  v_old JSONB;
  v_new JSONB;
  v_payload TEXT;
  v_entry_hash TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_record_id := OLD.id::TEXT;
    v_old := to_jsonb(OLD);
    v_new := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    v_record_id := NEW.id::TEXT;
    v_old := NULL;
    v_new := to_jsonb(NEW);
  ELSE
    v_record_id := NEW.id::TEXT;
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
  END IF;

  SELECT COALESCE(entry_hash, repeat('0', 64)) INTO v_prev_hash
  FROM audit_logs ORDER BY id DESC LIMIT 1;
  IF v_prev_hash IS NULL THEN
    v_prev_hash := repeat('0', 64);
  END IF;

  v_payload := v_prev_hash || '|' || TG_TABLE_NAME || '|' || v_record_id || '|' || TG_OP || '|' || COALESCE(v_old::TEXT, '') || '|' || COALESCE(v_new::TEXT, '');
  v_entry_hash := encode(sha256(convert_to(v_payload, 'UTF8')), 'hex');

  INSERT INTO audit_logs(actor_id, table_name, record_id, action, old_data, new_data, prev_hash, entry_hash, created_at)
  VALUES (NULL, TG_TABLE_NAME, v_record_id, TG_OP, v_old, v_new, v_prev_hash, v_entry_hash, CURRENT_TIMESTAMP);

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_rooms ON "rooms";
CREATE TRIGGER trg_audit_rooms AFTER INSERT OR UPDATE OR DELETE ON "rooms" FOR EACH ROW EXECUTE FUNCTION fn_audit_row_change();

DROP TRIGGER IF EXISTS trg_audit_reservations ON "reservations";
CREATE TRIGGER trg_audit_reservations AFTER INSERT OR UPDATE OR DELETE ON "reservations" FOR EACH ROW EXECUTE FUNCTION fn_audit_row_change();

DROP TRIGGER IF EXISTS trg_audit_payments ON "payments";
CREATE TRIGGER trg_audit_payments AFTER INSERT OR UPDATE OR DELETE ON "payments" FOR EACH ROW EXECUTE FUNCTION fn_audit_row_change();

DROP TRIGGER IF EXISTS trg_audit_promos ON "promos";
CREATE TRIGGER trg_audit_promos AFTER INSERT OR UPDATE OR DELETE ON "promos" FOR EACH ROW EXECUTE FUNCTION fn_audit_row_change();

-- Closed-period guard trigger (prevents modifying reservations/payments in locked months)
CREATE OR REPLACE FUNCTION fn_guard_closed_period()
RETURNS TRIGGER AS $$
DECLARE
  v_period VARCHAR(7);
  v_locked BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'reservations' THEN
    v_period := TO_CHAR(COALESCE(NEW.check_in, OLD.check_in), 'YYYY-MM');
  ELSE
    v_period := TO_CHAR(COALESCE(NEW.created_at, OLD.created_at), 'YYYY-MM');
  END IF;

  SELECT is_locked INTO v_locked FROM closed_periods WHERE period_month = v_period;
  IF COALESCE(v_locked, FALSE) = TRUE THEN
    RAISE EXCEPTION '[CLOSED_PERIOD] Periode % sudah ditutup dan terkunci.', v_period;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_closed_period_res ON "reservations";
CREATE TRIGGER trg_guard_closed_period_res BEFORE INSERT OR UPDATE OR DELETE ON "reservations" FOR EACH ROW EXECUTE FUNCTION fn_guard_closed_period();

DROP TRIGGER IF EXISTS trg_guard_closed_period_pay ON "payments";
CREATE TRIGGER trg_guard_closed_period_pay BEFORE INSERT OR UPDATE OR DELETE ON "payments" FOR EACH ROW EXECUTE FUNCTION fn_guard_closed_period();

-- Review integrity trigger: only completed reservations may be reviewed even via direct SQL
CREATE OR REPLACE FUNCTION fn_guard_review_completed()
RETURNS TRIGGER AS $$
DECLARE
  v_status "ReservationStatus";
BEGIN
  SELECT status INTO v_status FROM reservations WHERE id = NEW.reservation_id;
  IF v_status IS DISTINCT FROM 'completed' THEN
    RAISE EXCEPTION '[REVIEW_INVALID] Ulasan hanya diperbolehkan untuk reservasi berstatus completed.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_review_completed ON "reviews";
CREATE TRIGGER trg_guard_review_completed BEFORE INSERT ON "reviews" FOR EACH ROW EXECUTE FUNCTION fn_guard_review_completed();

-- Auto-compute total_nights trigger on reservations
CREATE OR REPLACE FUNCTION fn_sync_reservation_totals()
RETURNS TRIGGER AS $$
BEGIN
  NEW.total_nights := GREATEST(1, (NEW.check_out - NEW.check_in));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_reservation_totals ON "reservations";
CREATE TRIGGER trg_sync_reservation_totals BEFORE INSERT OR UPDATE OF check_in, check_out ON "reservations" FOR EACH ROW EXECUTE FUNCTION fn_sync_reservation_totals();

-- ==================== STORED PROCEDURES WITH OUTPUT PARAMETERS ====================

CREATE OR REPLACE PROCEDURE sp_checkout_reservation(
  IN p_reservation_id INT,
  OUT p_code INT,
  OUT p_message TEXT
)
LANGUAGE plpgsql AS $$
DECLARE
  v_status "ReservationStatus";
BEGIN
  SELECT status INTO v_status FROM reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    p_code := 404;
    p_message := 'Reservasi tidak ditemukan';
    RETURN;
  END IF;

  IF v_status <> 'checked_in' THEN
    p_code := 409;
    p_message := 'Check-out hanya sah untuk reservasi berstatus checked_in';
    RETURN;
  END IF;

  UPDATE reservations
  SET status = 'completed', checked_out_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
  WHERE id = p_reservation_id;

  p_code := 0;
  p_message := 'Check-out berhasil diproses oleh prosedur tersimpan';
END;
$$;

CREATE OR REPLACE PROCEDURE sp_expire_overdue_reservations(
  OUT p_expired_count INT
)
LANGUAGE plpgsql AS $$
BEGIN
  WITH expired_rows AS (
    UPDATE reservations
    SET status = 'expired', updated_at = CURRENT_TIMESTAMP
    WHERE status = 'pending_payment' AND expires_at <= CURRENT_TIMESTAMP
    RETURNING id
  )
  SELECT COUNT(*)::INT INTO p_expired_count FROM expired_rows;

  UPDATE payments
  SET status = 'expired', updated_at = CURRENT_TIMESTAMP
  WHERE status = 'pending'
    AND reservation_id IN (SELECT id FROM reservations WHERE status = 'expired');
END;
$$;

CREATE OR REPLACE PROCEDURE sp_refresh_daily_revenue_summary(IN p_date DATE)
LANGUAGE plpgsql AS $$
DECLARE
  v_paid_count INT;
  v_total_rev NUMERIC(14,2);
  v_occ_nights INT;
BEGIN
  SELECT COUNT(*)::INT, COALESCE(SUM(amount), 0)::NUMERIC(14,2)
  INTO v_paid_count, v_total_rev
  FROM payments
  WHERE status = 'paid' AND DATE(COALESCE(paid_at, created_at)) = p_date;

  SELECT COALESCE(SUM(total_nights), 0)::INT
  INTO v_occ_nights
  FROM reservations
  WHERE DATE(check_in) = p_date AND status IN ('confirmed', 'checked_in', 'completed');

  INSERT INTO daily_revenue_summaries(summary_date, paid_count, total_revenue, occupied_nights, updated_at)
  VALUES (p_date, v_paid_count, v_total_rev, v_occ_nights, CURRENT_TIMESTAMP)
  ON CONFLICT (summary_date) DO UPDATE
    SET paid_count = EXCLUDED.paid_count,
        total_revenue = EXCLUDED.total_revenue,
        occupied_nights = EXCLUDED.occupied_nights,
        updated_at = CURRENT_TIMESTAMP;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_anonymize_user_pii(
  IN p_user_id INT,
  OUT p_code INT,
  OUT p_message TEXT
)
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user_id) THEN
    p_code := 404;
    p_message := 'Pengguna tidak ditemukan';
    RETURN;
  END IF;

  UPDATE users
  SET name = 'Pengguna Anonim #' || p_user_id,
      email = 'anon_' || p_user_id || '@anonymized.hostelia.local',
      phone = NULL,
      is_active = FALSE,
      anonymized_at = CURRENT_TIMESTAMP,
      deleted_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
  WHERE id = p_user_id;

  UPDATE reservations
  SET identity_number = NULL,
      identity_encrypted = NULL,
      notes = '[DATA PRIBADI DIANONIMKAN]'
  WHERE user_id = p_user_id;

  p_code := 0;
  p_message := 'Anonimisasi PII selesai tanpa mengubah total transaksi keuangan';
END;
$$;

-- ==================== LAYERED VIEWS & FULL-TEXT INDEX ====================

CREATE OR REPLACE VIEW v_dashboard_kpi AS
SELECT
  (SELECT COUNT(*)::INT FROM rooms WHERE deleted_at IS NULL) AS total_rooms,
  (SELECT COUNT(*)::INT FROM rooms WHERE deleted_at IS NULL AND status = 'active') AS active_rooms,
  (SELECT COUNT(DISTINCT room_id)::INT FROM reservations WHERE status = 'checked_in') AS occupied_today,
  (SELECT COUNT(*)::INT FROM reservations WHERE status IN ('confirmed', 'checked_in') OR (status = 'pending_payment' AND expires_at > CURRENT_TIMESTAMP)) AS active_reservations,
  (SELECT COALESCE(SUM(amount), 0)::NUMERIC(14,2) FROM payments WHERE status = 'paid') AS total_paid_revenue;

CREATE OR REPLACE VIEW v_public_rooms_limited AS
SELECT id, room_number, name, slug, description, capacity, price_per_night, status
FROM rooms
WHERE status = 'active' AND deleted_at IS NULL;

CREATE OR REPLACE VIEW v_guest_reservations_scoped AS
SELECT id, booking_code, user_id, room_id, check_in, check_out, guest_count, total_nights, total_price, discount_amount, status, created_at
FROM reservations;

CREATE INDEX IF NOT EXISTS "rooms_fts_idx"
  ON "rooms" USING GIN (to_tsvector('simple', coalesce("name", '') || ' ' || coalesce("description", '')));
CREATE INDEX IF NOT EXISTS "hostel_faqs_fts_idx"
  ON "hostel_faqs" USING GIN (to_tsvector('simple', coalesce("question", '') || ' ' || coalesce("answer", '')));

-- Least-privilege database role pattern (safe on managed Supabase if CREATEROLE is restricted)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hostelia_readonly') THEN
    CREATE ROLE hostelia_readonly NOLOGIN;
  END IF;
  GRANT SELECT ON v_public_rooms_limited, v_room_rating_summary TO hostelia_readonly;
  REVOKE UPDATE, DELETE ON audit_logs FROM hostelia_readonly;
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END $$;
