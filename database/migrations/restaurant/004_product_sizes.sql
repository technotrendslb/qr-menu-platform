CREATE TABLE IF NOT EXISTS item_sizes (
 id INT AUTO_INCREMENT PRIMARY KEY,
 item_id INT NOT NULL,
 name VARCHAR(80) NOT NULL,
 price DECIMAL(10,2) NOT NULL,
 sort_order INT NOT NULL DEFAULT 0,
 FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
 INDEX idx_sizes_item(item_id,sort_order,id)
) ENGINE=InnoDB;
SET @size_column_sql = (SELECT IF(COUNT(*)=0, 'ALTER TABLE order_items ADD COLUMN size_name VARCHAR(80) NULL', 'SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_items' AND COLUMN_NAME='size_name');
PREPARE size_column_stmt FROM @size_column_sql;
EXECUTE size_column_stmt;
DEALLOCATE PREPARE size_column_stmt;
