CREATE TABLE IF NOT EXISTS item_labels (
 id INT AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(80) NOT NULL UNIQUE,
 icon VARCHAR(30) NOT NULL DEFAULT 'leaf'
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS item_label_links (
 item_id INT NOT NULL, label_id INT NOT NULL,
 PRIMARY KEY(item_id,label_id),
 FOREIGN KEY(item_id) REFERENCES items(id) ON DELETE CASCADE,
 FOREIGN KEY(label_id) REFERENCES item_labels(id) ON DELETE CASCADE
) ENGINE=InnoDB;
INSERT IGNORE INTO item_labels(name,icon) VALUES ('Seasonal','leaf'),('Chef selection','chef'),('Spicy','flame'),('Vegetarian','sprout');
SET @icon_column_sql = (SELECT IF(COUNT(*)=0, 'ALTER TABLE item_sizes ADD COLUMN icon VARCHAR(30) NOT NULL DEFAULT ''circle''', 'SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='item_sizes' AND COLUMN_NAME='icon');
PREPARE icon_column_stmt FROM @icon_column_sql;
EXECUTE icon_column_stmt;
DEALLOCATE PREPARE icon_column_stmt;
