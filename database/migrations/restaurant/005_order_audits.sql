CREATE TABLE IF NOT EXISTS order_audits (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT NOT NULL,
  action VARCHAR(30) NOT NULL,
  customer_name VARCHAR(120) NOT NULL,
  customer_phone VARCHAR(40) NOT NULL,
  order_type ENUM('table','pickup','delivery') NOT NULL,
  table_id INT NULL,
  status VARCHAR(30) NOT NULL,
  total DECIMAL(10,2) NOT NULL,
  snapshot JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_order_audits_order_created (order_id,created_at),
  INDEX idx_order_audits_phone_created (customer_phone,created_at),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;

