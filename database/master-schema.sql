CREATE TABLE IF NOT EXISTS menu_plans (
 code VARCHAR(20) PRIMARY KEY, name VARCHAR(80) NOT NULL, description VARCHAR(500) NOT NULL,
 annual_price DECIMAL(12,2) NOT NULL, sort_order INT NOT NULL, features TEXT NULL
) ENGINE=InnoDB;
INSERT IGNORE INTO menu_plans(code,name,description,annual_price,sort_order) VALUES
 ('simple','Simple','A clean, text-first QR menu with categories, item labels and size prices. No online ordering.',39,1),
 ('deluxe','Deluxe','A modern photo menu with featured dishes, offers and your restaurant branding. No online ordering.',59,2),
 ('ordering','Ordering','The complete menu with table QR codes, in-app orders and WhatsApp ordering.',60,3);
CREATE TABLE IF NOT EXISTS customers (
 id INT AUTO_INCREMENT PRIMARY KEY, restaurant VARCHAR(255) NOT NULL,
 name VARCHAR(120), phone VARCHAR(40), email VARCHAR(254), slug VARCHAR(110) NOT NULL UNIQUE,
 menu_url TEXT, admin_url TEXT, price DECIMAL(12,2) DEFAULT 60,
 expires_at DATE NOT NULL, created_at DATE DEFAULT (CURRENT_DATE)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS payments (
 id INT AUTO_INCREMENT PRIMARY KEY, customer_id INT NOT NULL, amount DECIMAL(12,2) NOT NULL,
 method VARCHAR(40), note TEXT, period_end DATE, paid_at DATE DEFAULT (CURRENT_DATE),
 INDEX idx_payments_customer (customer_id),
 CONSTRAINT fk_payments_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS expenses (
 id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(150) NOT NULL, category VARCHAR(60),
 amount DECIMAL(12,2) NOT NULL, spent_at DATE DEFAULT (CURRENT_DATE)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS leads (
 id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120), phone VARCHAR(40), message TEXT,
 created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS expense_bills (
 id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(150) NOT NULL, category VARCHAR(60) NOT NULL,
 amount DECIMAL(12,2) NOT NULL, due_at DATE NOT NULL, status VARCHAR(12) NOT NULL DEFAULT 'pending',
 last_paid_at DATE NULL, INDEX idx_bills_due(status,due_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS database_registry (
 customer_id INT PRIMARY KEY, db_name VARCHAR(64) NOT NULL UNIQUE,
 db_user VARCHAR(32) NOT NULL, db_password VARCHAR(128) NOT NULL,
 admin_hash VARCHAR(255) NOT NULL, token_secret VARCHAR(128) NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'provisioning', schema_version INT NOT NULL DEFAULT 0,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS email_service (
 id TINYINT PRIMARY KEY, settings JSON NOT NULL, refresh_cipher TEXT, access_cipher TEXT,
 access_expires DATETIME NULL, auth_status VARCHAR(30) NOT NULL DEFAULT 'not_connected',
 auth_error VARCHAR(255), last_attempt DATETIME NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS platform_settings (
 id TINYINT PRIMARY KEY, settings JSON NOT NULL,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS admin_users (
 id INT AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(120) NOT NULL,
 email VARCHAR(254) NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL,
 role VARCHAR(20) NOT NULL DEFAULT 'staff',
 permissions JSON NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'active',
 last_login DATETIME NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 INDEX idx_admin_users_status_role(status,role)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS email_oauth_states (
 state_hash CHAR(64) PRIMARY KEY, browser_hash CHAR(64) NOT NULL, verifier_cipher TEXT NOT NULL, expires_at DATETIME NOT NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS email_branding (
 customer_id INT PRIMARY KEY, display_name VARCHAR(120), reply_to VARCHAR(254), accent CHAR(7) DEFAULT '#183f32', footer VARCHAR(255),
 FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS email_queue (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, customer_id INT NULL, event_type VARCHAR(40) NOT NULL,
 dedupe_key VARCHAR(190) NOT NULL UNIQUE, recipient VARCHAR(254) NOT NULL, payload_cipher MEDIUMTEXT NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'pending', attempts INT NOT NULL DEFAULT 0, available_at DATETIME DEFAULT CURRENT_TIMESTAMP,
 expires_at DATETIME NOT NULL, last_error VARCHAR(255), gmail_id VARCHAR(160), created_at DATETIME DEFAULT CURRENT_TIMESTAMP, sent_at DATETIME NULL,
 INDEX idx_email_queue_ready(status,available_at), INDEX idx_email_queue_tenant(customer_id,created_at),
 FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS email_logs (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, queue_id BIGINT NOT NULL, customer_id INT NULL, outcome VARCHAR(24) NOT NULL,
 error_code VARCHAR(120), created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_email_logs_rate(created_at), INDEX idx_email_logs_tenant(customer_id,created_at),
 FOREIGN KEY (queue_id) REFERENCES email_queue(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS password_reset_tokens (
 token_hash CHAR(64) PRIMARY KEY, customer_id INT NOT NULL, expires_at DATETIME NOT NULL, used_at DATETIME NULL,
 FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS email_request_limits (
 bucket_hash CHAR(64) PRIMARY KEY, window_start DATETIME NOT NULL, hits INT NOT NULL DEFAULT 1
) ENGINE=InnoDB;
