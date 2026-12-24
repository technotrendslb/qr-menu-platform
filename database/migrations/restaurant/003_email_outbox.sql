CREATE TABLE IF NOT EXISTS email_outbox (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 event_type VARCHAR(40) NOT NULL,
 payload JSON NOT NULL,
 created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
 dispatched_at DATETIME NULL,
 INDEX idx_outbox_pending(dispatched_at,id)
) ENGINE=InnoDB;
