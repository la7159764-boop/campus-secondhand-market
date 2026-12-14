-- PostgreSQL production DDL for 校园集市 (Campus Secondhand Trading Platform v2.0)
-- Aligned with 需求分析报告 FR01-FR12, 系统设计报告, and server.mjs SQLite implementation.

CREATE TABLE users (
  id uuid PRIMARY KEY,
  username varchar(24) UNIQUE NOT NULL,
  nickname varchar(40) NOT NULL,
  password_hash text NOT NULL,
  student_hash text UNIQUE,
  student_masked varchar(20),
  department varchar(40) NOT NULL DEFAULT '',
  verified boolean NOT NULL DEFAULT false,
  role varchar(10) NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  account_status varchar(12) NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'restricted')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE products (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES users(id),
  title varchar(50) NOT NULL,
  category varchar(30) NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  original_price_cents integer NOT NULL DEFAULT 0 CHECK (original_price_cents >= 0),
  condition varchar(20) NOT NULL,
  campus_location varchar(40) NOT NULL,
  description text NOT NULL,
  visual_key varchar(32) NOT NULL DEFAULT 'box',
  images_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  status varchar(12) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reserved', 'sold', 'hidden')),
  views integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_search ON products(status, category, price_cents, created_at DESC);

CREATE TABLE favorites (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE wants (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id),
  title varchar(50) NOT NULL,
  category varchar(30) NOT NULL,
  budget_cents integer NOT NULL CHECK (budget_cents >= 0),
  campus_location varchar(40) NOT NULL,
  description text NOT NULL,
  status varchar(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE orders (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES products(id),
  buyer_id uuid NOT NULL REFERENCES users(id),
  seller_id uuid NOT NULL REFERENCES users(id),
  title_snapshot varchar(50) NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  meetup_location varchar(40) NOT NULL,
  buyer_note varchar(200) NOT NULL DEFAULT '',
  status varchar(12) NOT NULL CHECK (status IN ('pending', 'delivery', 'completed', 'cancelled')),
  cancel_requested boolean NOT NULL DEFAULT false,
  cancel_request_reason text,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  CHECK (buyer_id <> seller_id)
);
CREATE UNIQUE INDEX one_active_order_per_product
  ON orders(product_id) WHERE status IN ('pending', 'delivery');

CREATE TABLE reviews (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders(id),
  reviewer_id uuid NOT NULL REFERENCES users(id),
  target_id uuid NOT NULL REFERENCES users(id),
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  tags_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  body varchar(300) NOT NULL,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, reviewer_id),
  CHECK (reviewer_id <> target_id)
);

CREATE TABLE conversations (
  id uuid PRIMARY KEY,
  user_a uuid NOT NULL REFERENCES users(id),
  user_b uuid NOT NULL REFERENCES users(id),
  context_type varchar(10) NOT NULL CHECK (context_type IN ('product', 'want')),
  context_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (user_a < user_b),
  UNIQUE (user_a, user_b, context_type, context_id)
);

CREATE TABLE messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES users(id),
  body varchar(500) NOT NULL,
  attached_product_id uuid REFERENCES products(id),
  read_by_recipient boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_cursor ON messages(conversation_id, id);

CREATE TABLE reports (
  id uuid PRIMARY KEY,
  reporter_id uuid NOT NULL REFERENCES users(id),
  object_type varchar(20) NOT NULL CHECK (object_type IN ('product', 'order', 'want', 'review')),
  object_id uuid NOT NULL,
  object_title varchar(100) NOT NULL,
  reason text NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dismissed', 'resolved')),
  action_taken varchar(24),
  resolution text,
  handled_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES users(id),
  actor_name varchar(40) NOT NULL DEFAULT '',
  action text NOT NULL,
  object_type varchar(24) NOT NULL DEFAULT '',
  object_id text NOT NULL DEFAULT '',
  before_state jsonb,
  after_state jsonb,
  request_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE idempotency_keys (
  user_id uuid NOT NULL REFERENCES users(id),
  idem_key text NOT NULL,
  request_hash text NOT NULL,
  status_code integer NOT NULL,
  response_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, idem_key)
);
-- Service transactions validate verified identity, account_status, ownership,
-- order state machine transitions, review participants, and admin RBAC.
