CREATE TABLE IF NOT EXISTS ai_settings (
  id TINYINT NOT NULL PRIMARY KEY DEFAULT 1,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  welcome_message VARCHAR(255) NOT NULL DEFAULT 'Welcome! How can I help you?',
  allow_ordering TINYINT(1) NOT NULL DEFAULT 1,
  recommend_offers TINYINT(1) NOT NULL DEFAULT 1,
  daily_limit INT NOT NULL DEFAULT 500
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ai_carts (
  session_id CHAR(32) NOT NULL PRIMARY KEY,
  items_json MEDIUMTEXT NOT NULL,
  status ENUM('open','pending') NOT NULL DEFAULT 'open',
  customer_name VARCHAR(120) NULL,
  notes VARCHAR(1000) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ai_usage (
  usage_day DATE NOT NULL PRIMARY KEY,
  requests INT NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ai_rate (
  ip VARCHAR(45) NOT NULL,
  window_start DATETIME NOT NULL,
  hits INT NOT NULL DEFAULT 0,
  PRIMARY KEY (ip,window_start)
) ENGINE=InnoDB;

SET @ai_session_column_sql = (SELECT IF(COUNT(*)=0, 'ALTER TABLE orders ADD COLUMN ai_session_id CHAR(32) NULL', 'SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='orders' AND COLUMN_NAME='ai_session_id');
PREPARE ai_session_column_stmt FROM @ai_session_column_sql;
EXECUTE ai_session_column_stmt;
DEALLOCATE PREPARE ai_session_column_stmt;

SET @ai_ingredients_column_sql = (SELECT IF(COUNT(*)=0, 'ALTER TABLE items ADD COLUMN ingredients TEXT NULL', 'SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='items' AND COLUMN_NAME='ingredients');
PREPARE ai_ingredients_column_stmt FROM @ai_ingredients_column_sql;
EXECUTE ai_ingredients_column_stmt;
DEALLOCATE PREPARE ai_ingredients_column_stmt;

SET @ai_allergens_column_sql = (SELECT IF(COUNT(*)=0, 'ALTER TABLE items ADD COLUMN allergens TEXT NULL', 'SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='items' AND COLUMN_NAME='allergens');
PREPARE ai_allergens_column_stmt FROM @ai_allergens_column_sql;
EXECUTE ai_allergens_column_stmt;
DEALLOCATE PREPARE ai_allergens_column_stmt;
