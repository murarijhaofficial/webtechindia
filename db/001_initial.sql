BEGIN;
CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL CHECK (email=lower(email)),
 password_hash text NOT NULL, role text NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','admin')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS rate_limits (
 bucket text NOT NULL, window_start bigint NOT NULL, hits integer NOT NULL DEFAULT 1,
 PRIMARY KEY(bucket,window_start)
);
CREATE TABLE IF NOT EXISTS enquiries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES users(id) ON DELETE SET NULL,
 name text NOT NULL, email text NOT NULL, service text NOT NULL, message text NOT NULL,
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','read','closed')), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS enquiries_recent_idx ON enquiries(created_at DESC);
CREATE TABLE IF NOT EXISTS payment_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id),
 provider_order_id text UNIQUE NOT NULL, amount_paise integer NOT NULL CHECK(amount_paise>0),
 currency text NOT NULL CHECK(currency='INR'), status text NOT NULL DEFAULT 'created' CHECK(status IN ('created','paid')),
 provider_payment_id text UNIQUE, created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz
);
CREATE INDEX IF NOT EXISTS payment_orders_user_idx ON payment_orders(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS payment_events (
 event_id text PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
