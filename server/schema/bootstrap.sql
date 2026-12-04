-- Schema only: no customer records or credentials. Uses the selected DB_NAME.

CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  contact_number VARCHAR(30) DEFAULT '',
  address VARCHAR(255) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_customer_name (full_name)
);

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(80) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin','customer') NOT NULL,
  customer_id INT NULL UNIQUE,
  status ENUM('pending','active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_user_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS credit_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  items_purchased TEXT NOT NULL,
  total_amount DECIMAL(10,2) NOT NULL,
  purchase_date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_credit_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT,
  CHECK (total_amount > 0),
  INDEX idx_credit_customer_date (customer_id, purchase_date)
);

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  payment_date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payment_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT,
  CHECK (amount > 0),
  INDEX idx_payment_customer_date (customer_id, payment_date)
);

CREATE TABLE IF NOT EXISTS settings (
 id TINYINT PRIMARY KEY, threshold_cents BIGINT NOT NULL DEFAULT 100000,
 penalty_mode ENUM('fixed','percent') NOT NULL DEFAULT 'fixed', penalty_value INT NOT NULL DEFAULT 0,
 grace_days INT NOT NULL DEFAULT 0, penalty_cap_cents BIGINT NOT NULL DEFAULT 0,
 reminder_days VARCHAR(80) NOT NULL DEFAULT '7,3,1', version INT NOT NULL DEFAULT 1
);
INSERT IGNORE INTO settings(id) VALUES(1);
CREATE TABLE IF NOT EXISTS term_rates (months TINYINT PRIMARY KEY, rate_bps INT NOT NULL);
INSERT IGNORE INTO term_rates VALUES (1,200),(3,500),(6,1000),(9,1500),(12,2000);
CREATE TABLE IF NOT EXISTS customer_limits (customer_id INT PRIMARY KEY, limit_cents BIGINT NULL, FOREIGN KEY(customer_id) REFERENCES customers(id));
CREATE TABLE IF NOT EXISTS products (
 id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(150) NOT NULL, category VARCHAR(100) NOT NULL,
 description TEXT, price_cents BIGINT NOT NULL, stock INT NOT NULL, available BOOLEAN NOT NULL DEFAULT TRUE,
 eligible BOOLEAN NOT NULL DEFAULT TRUE, CHECK(price_cents > 0), CHECK(stock >= 0)
);
CREATE TABLE IF NOT EXISTS debts (
 id INT AUTO_INCREMENT PRIMARY KEY, customer_id INT NOT NULL, kind ENUM('cash','product','legacy') NOT NULL,
 description VARCHAR(500) NOT NULL, principal_cents BIGINT NOT NULL, interest_cents BIGINT NOT NULL,
 months TINYINT NOT NULL, rate_bps INT NOT NULL, threshold_cents BIGINT NOT NULL,
 penalty_mode ENUM('fixed','percent') NOT NULL, penalty_value INT NOT NULL, grace_days INT NOT NULL, penalty_cap_cents BIGINT NOT NULL,
 status ENUM('requested','approved','rejected','active','completed') NOT NULL DEFAULT 'requested',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, proposed_date DATE NOT NULL, released_date DATE NULL,
 decision_note VARCHAR(500) NULL, legacy_credit_id INT NULL UNIQUE,
 request_key VARCHAR(100) NULL UNIQUE, request_hash CHAR(64) NULL,
 FOREIGN KEY(customer_id) REFERENCES customers(id), FOREIGN KEY(legacy_credit_id) REFERENCES credit_transactions(id),
 INDEX(customer_id,status), CHECK(principal_cents > 0), CHECK(interest_cents >= 0)
);
CREATE TABLE IF NOT EXISTS debt_items (
 debt_id INT NOT NULL, product_id INT NOT NULL, product_name VARCHAR(150) NOT NULL,
 quantity INT NOT NULL, unit_cents BIGINT NOT NULL, PRIMARY KEY(debt_id,product_id),
 FOREIGN KEY(debt_id) REFERENCES debts(id), FOREIGN KEY(product_id) REFERENCES products(id)
);
CREATE TABLE IF NOT EXISTS installments (
 id INT AUTO_INCREMENT PRIMARY KEY, debt_id INT NOT NULL, number INT NOT NULL, due_date DATE NOT NULL,
 principal_cents BIGINT NOT NULL, interest_cents BIGINT NOT NULL, penalty_cents BIGINT NOT NULL DEFAULT 0,
 penalty_assessed BOOLEAN NOT NULL DEFAULT FALSE, principal_paid BIGINT NOT NULL DEFAULT 0,
 interest_paid BIGINT NOT NULL DEFAULT 0, penalty_paid BIGINT NOT NULL DEFAULT 0, last_paid_date DATE NULL,
 UNIQUE(debt_id,number), INDEX(due_date), FOREIGN KEY(debt_id) REFERENCES debts(id),
 CHECK(principal_paid BETWEEN 0 AND principal_cents), CHECK(interest_paid BETWEEN 0 AND interest_cents), CHECK(penalty_paid BETWEEN 0 AND penalty_cents)
);
CREATE TABLE IF NOT EXISTS payment_transactions (
 id INT AUTO_INCREMENT PRIMARY KEY, reference VARCHAR(80) NOT NULL UNIQUE, request_key VARCHAR(100) NOT NULL UNIQUE, request_hash CHAR(64) NULL,
 customer_id INT NOT NULL, amount_cents BIGINT NOT NULL, payment_date DATE NOT NULL,
 method ENUM('Cash','GCash','Maya','Bank transfer','Other','Legacy') NOT NULL, external_ref VARCHAR(150) NULL,
 notes VARCHAR(500) NOT NULL DEFAULT '', confirmed_by INT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 reversed_at TIMESTAMP NULL, reversal_reason VARCHAR(500) NULL, legacy_payment_id INT NULL UNIQUE,
 active_external_ref VARCHAR(150) GENERATED ALWAYS AS (IF(reversed_at IS NULL,external_ref,NULL)) STORED,
 FOREIGN KEY(customer_id) REFERENCES customers(id), FOREIGN KEY(confirmed_by) REFERENCES users(id), FOREIGN KEY(legacy_payment_id) REFERENCES payments(id),
 UNIQUE(method,active_external_ref), INDEX(customer_id,payment_date), CHECK(amount_cents > 0)
);
CREATE TABLE IF NOT EXISTS payment_allocations (
 payment_id INT NOT NULL, installment_id INT NOT NULL, principal_cents BIGINT NOT NULL,
 interest_cents BIGINT NOT NULL, penalty_cents BIGINT NOT NULL, PRIMARY KEY(payment_id,installment_id),
 FOREIGN KEY(payment_id) REFERENCES payment_transactions(id), FOREIGN KEY(installment_id) REFERENCES installments(id)
);
CREATE TABLE IF NOT EXISTS inventory_movements (
 id INT AUTO_INCREMENT PRIMARY KEY, product_id INT NOT NULL, debt_id INT NULL, delta INT NOT NULL,
 actor_id INT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, reason VARCHAR(150) NOT NULL,
 FOREIGN KEY(product_id) REFERENCES products(id), FOREIGN KEY(debt_id) REFERENCES debts(id), FOREIGN KEY(actor_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS notifications (
 id INT AUTO_INCREMENT PRIMARY KEY, customer_id INT NOT NULL, event_key VARCHAR(150) NOT NULL UNIQUE,
 message VARCHAR(500) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, read_at TIMESTAMP NULL,
 FOREIGN KEY(customer_id) REFERENCES customers(id), INDEX(customer_id,read_at)
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, actor_id INT NULL, action VARCHAR(80) NOT NULL, entity_id VARCHAR(80) NOT NULL,
 details JSON NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(actor_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash CHAR(64) PRIMARY KEY, user_id INT NOT NULL, expires_at DATETIME NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id), INDEX(expires_at)
);
CREATE TABLE IF NOT EXISTS migration_log (name VARCHAR(80) PRIMARY KEY, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS customer_photos (
 customer_id INT PRIMARY KEY, mime_type VARCHAR(30) NOT NULL,
 image_data MEDIUMBLOB NOT NULL, image_version CHAR(64) NOT NULL,
 FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS product_photos (
 product_id INT PRIMARY KEY, mime_type VARCHAR(30) NOT NULL,
 image_data MEDIUMBLOB NOT NULL, image_version CHAR(64) NOT NULL,
 FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS admin_photos (
 user_id INT PRIMARY KEY, mime_type VARCHAR(30) NOT NULL,
 image_data MEDIUMBLOB NOT NULL, image_version CHAR(64) NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
