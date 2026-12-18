-- 1. View Ringkasan Rating Kamar (JOIN + Agregasi)
CREATE OR REPLACE VIEW v_room_rating_summary AS
SELECT
  r.id AS room_id,
  r.room_number,
  r.name AS room_name,
  r.capacity,
  r.price_per_night,
  r.status,
  COUNT(rev.id)::INT AS review_count,
  ROUND(AVG(rev.rating)::NUMERIC, 1) AS average_rating
FROM rooms r
LEFT JOIN reviews rev
  ON rev.room_id = r.id
  AND rev.is_visible = TRUE
GROUP BY r.id, r.room_number, r.name, r.capacity, r.price_per_night, r.status;

-- 2. View Laporan Reservasi & Pembayaran Terbaru (Multi-table JOIN + LATERAL)
CREATE OR REPLACE VIEW v_reservation_report AS
SELECT
  res.id AS reservation_id,
  res.booking_code,
  u.name AS guest_name,
  u.email AS guest_email,
  r.room_number,
  r.name AS room_name,
  res.check_in,
  res.check_out,
  res.total_nights,
  res.total_price,
  res.status AS reservation_status,
  p.status AS payment_status,
  p.payment_method,
  p.paid_at
FROM reservations res
INNER JOIN users u ON u.id = res.user_id
INNER JOIN rooms r ON r.id = res.room_id
LEFT JOIN LATERAL (
  SELECT pay.status, pay.payment_method, pay.paid_at
  FROM payments pay
  WHERE pay.reservation_id = res.id
  ORDER BY pay.created_at DESC, pay.id DESC
  LIMIT 1
) p ON TRUE;

-- 3. Trigger Function & Triggers untuk memperbarui updated_at otomatis di level database
CREATE OR REPLACE FUNCTION fn_touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_reviews_touch_updated_at ON reviews;
CREATE TRIGGER trg_reviews_touch_updated_at
BEFORE UPDATE ON reviews
FOR EACH ROW
EXECUTE FUNCTION fn_touch_updated_at();

DROP TRIGGER IF EXISTS trg_rooms_touch_updated_at ON rooms;
CREATE TRIGGER trg_rooms_touch_updated_at
BEFORE UPDATE ON rooms
FOR EACH ROW
EXECUTE FUNCTION fn_touch_updated_at();

-- 4. Stored Function untuk memeriksa ketersediaan kamar (aturan same-day turnover)
CREATE OR REPLACE FUNCTION fn_check_room_available(
  p_room_id INT,
  p_check_in DATE,
  p_check_out DATE
)
RETURNS BOOLEAN AS $$
DECLARE
  v_room_active BOOLEAN;
  v_has_conflict BOOLEAN;
BEGIN
  IF p_check_out <= p_check_in THEN
    RETURN FALSE;
  END IF;

  SELECT (status = 'active')
  INTO v_room_active
  FROM rooms
  WHERE id = p_room_id;

  IF COALESCE(v_room_active, FALSE) = FALSE THEN
    RETURN FALSE;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM reservations res
    WHERE res.room_id = p_room_id
      AND res.check_in < p_check_out
      AND res.check_out > p_check_in
      AND (
        res.status IN ('confirmed', 'checked_in')
        OR (res.status = 'pending_payment' AND res.expires_at > CURRENT_TIMESTAMP)
      )
  )
  INTO v_has_conflict;

  RETURN NOT v_has_conflict;
END;
$$ LANGUAGE plpgsql STABLE;
