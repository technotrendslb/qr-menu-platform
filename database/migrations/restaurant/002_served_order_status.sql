ALTER TABLE orders
  MODIFY status ENUM('new','accepted','preparing','ready','served','delivered','cancelled') NOT NULL DEFAULT 'new';
