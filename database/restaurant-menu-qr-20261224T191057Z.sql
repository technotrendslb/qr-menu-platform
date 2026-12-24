-- QR Menu Platform database backup
-- Database: qr_tenant_4_e352a02b
-- Created: 2026-12-24T19:10:57.178Z

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS=0;
CREATE DATABASE IF NOT EXISTS `qr_tenant_4_e352a02b` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `qr_tenant_4_e352a02b`;

-- Table ai_carts
DROP TABLE IF EXISTS `ai_carts`;
CREATE TABLE `ai_carts` (
  `session_id` char(32) NOT NULL,
  `items_json` mediumtext NOT NULL,
  `status` enum('open','pending') NOT NULL DEFAULT 'open',
  `customer_name` varchar(120) DEFAULT NULL,
  `notes` varchar(1000) DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`session_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table ai_rate
DROP TABLE IF EXISTS `ai_rate`;
CREATE TABLE `ai_rate` (
  `ip` varchar(45) NOT NULL,
  `window_start` datetime NOT NULL,
  `hits` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`ip`,`window_start`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `ai_rate` (`ip`,`window_start`,`hits`) VALUES
('::1','2026-12-11 18:52:00',2),
('::1','2026-12-11 18:53:00',1),
('::1','2026-12-11 18:54:00',1),
('::1','2026-12-11 18:55:00',1),
('::1','2026-12-11 18:56:00',1),
('::1','2026-12-11 18:59:00',1),
('::1','2026-12-11 19:00:00',2),
('::1','2026-12-11 19:01:00',1),
('::1','2026-12-11 19:03:00',4),
('::1','2026-12-11 19:04:00',2),
('::1','2026-12-12 15:39:00',2),
('::1','2026-12-12 15:40:00',3),
('::1','2026-12-13 21:09:00',2),
('::1','2026-12-13 21:10:00',1);

-- Table ai_settings
DROP TABLE IF EXISTS `ai_settings`;
CREATE TABLE `ai_settings` (
  `id` tinyint(4) NOT NULL DEFAULT 1,
  `enabled` tinyint(1) NOT NULL DEFAULT 0,
  `welcome_message` varchar(255) NOT NULL DEFAULT 'Welcome! How can I help you?',
  `allow_ordering` tinyint(1) NOT NULL DEFAULT 1,
  `recommend_offers` tinyint(1) NOT NULL DEFAULT 1,
  `daily_limit` int(11) NOT NULL DEFAULT 500,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `ai_settings` (`id`,`enabled`,`welcome_message`,`allow_ordering`,`recommend_offers`,`daily_limit`) VALUES
(1,1,'Welcome! How can I help you?',1,1,500);

-- Table ai_usage
DROP TABLE IF EXISTS `ai_usage`;
CREATE TABLE `ai_usage` (
  `usage_day` date NOT NULL,
  `requests` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`usage_day`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `ai_usage` (`usage_day`,`requests`) VALUES
('2026-12-11',16),
('2026-12-12',5),
('2026-12-13',3);

-- Table categories
DROP TABLE IF EXISTS `categories`;
CREATE TABLE `categories` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `categories` (`id`,`name`,`sort_order`) VALUES
(1,'Drink',0),
(4,'Burgers & Wraps',11),
(5,'Main Plates',12),
(6,'Desserts',13);

-- Table dining_tables
DROP TABLE IF EXISTS `dining_tables`;
CREATE TABLE `dining_tables` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(80) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `dining_tables` (`id`,`name`,`is_active`,`created_at`) VALUES
(1,'Table 1',1,'2026-12-02 21:28:03'),
(2,'Table 2',1,'2026-12-08 19:52:30');

-- Table email_outbox
DROP TABLE IF EXISTS `email_outbox`;
CREATE TABLE `email_outbox` (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `event_type` varchar(40) NOT NULL,
  `payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`payload`)),
  `created_at` datetime DEFAULT current_timestamp(),
  `dispatched_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_outbox_pending` (`dispatched_at`,`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `email_outbox` (`id`,`event_type`,`payload`,`created_at`,`dispatched_at`) VALUES
('1','order_confirmation','{}','2026-12-11 17:58:06','2026-12-11 17:58:07'),
('2','order_confirmation','{}','2026-12-13 20:08:30','2026-12-13 20:08:35'),
('3','order_confirmation','{}','2026-12-19 18:10:50','2026-12-19 18:11:01');

-- Table external_items
DROP TABLE IF EXISTS `external_items`;
CREATE TABLE `external_items` (
  `source` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `external_id` varchar(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `item_id` int(11) DEFAULT NULL,
  `synced_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`source`,`external_id`),
  KEY `item_id` (`item_id`),
  CONSTRAINT `external_items_ibfk_1` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `external_items` (`source`,`external_id`,`item_id`,`synced_at`) VALUES
('my-pos','SKU-1001',3,'2026-12-03 08:53:03');

-- Table item_label_links
DROP TABLE IF EXISTS `item_label_links`;
CREATE TABLE `item_label_links` (
  `item_id` int(11) NOT NULL,
  `label_id` int(11) NOT NULL,
  PRIMARY KEY (`item_id`,`label_id`),
  KEY `label_id` (`label_id`),
  CONSTRAINT `item_label_links_ibfk_1` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`) ON DELETE CASCADE,
  CONSTRAINT `item_label_links_ibfk_2` FOREIGN KEY (`label_id`) REFERENCES `item_labels` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `item_label_links` (`item_id`,`label_id`) VALUES
(3,3),
(15,4),
(19,1);

-- Table item_labels
DROP TABLE IF EXISTS `item_labels`;
CREATE TABLE `item_labels` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(80) NOT NULL,
  `icon` varchar(30) NOT NULL DEFAULT 'leaf',
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `item_labels` (`id`,`name`,`icon`) VALUES
(1,'Seasonal','leaf'),
(2,'Chef selection','chef'),
(3,'Spicy','flame'),
(4,'Vegetarian','sprout');

-- Table item_sizes
DROP TABLE IF EXISTS `item_sizes`;
CREATE TABLE `item_sizes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `item_id` int(11) NOT NULL,
  `name` varchar(80) NOT NULL,
  `price` decimal(10,2) NOT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `icon` varchar(30) NOT NULL DEFAULT 'circle',
  PRIMARY KEY (`id`),
  KEY `idx_sizes_item` (`item_id`,`sort_order`,`id`),
  CONSTRAINT `item_sizes_ibfk_1` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `item_sizes` (`id`,`item_id`,`name`,`price`,`sort_order`,`icon`) VALUES
(1,11,'Small','6.00',0,'circle'),
(2,11,'Large','10.00',1,'circle'),
(3,3,'s','3.00',0,'medium');

-- Table items
DROP TABLE IF EXISTS `items`;
CREATE TABLE `items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `category_id` int(11) NOT NULL,
  `name` varchar(150) NOT NULL,
  `description` text DEFAULT NULL,
  `price` decimal(10,2) NOT NULL,
  `unit` varchar(30) NOT NULL DEFAULT 'piece',
  `image` varchar(100) DEFAULT NULL,
  `is_available` tinyint(1) NOT NULL DEFAULT 1,
  `ingredients` text DEFAULT NULL,
  `allergens` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `category_id` (`category_id`),
  CONSTRAINT `items_ibfk_1` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=20 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `items` (`id`,`category_id`,`name`,`description`,`price`,`unit`,`image`,`is_available`,`ingredients`,`allergens`) VALUES
(1,1,'Cola','Cola','344.00','piece','84c2484abfd04ff9.jpg',1,NULL,NULL),
(3,1,'Classic Burger','Beef, lettuce and tomato','3.00','piece','r2/menu/4f385950817b2d7a.jpg',1,NULL,NULL),
(8,4,'Cheeseburger','Beef patty, cheddar, lettuce, tomato and house sauce.','13.00','piece',NULL,1,NULL,NULL),
(9,4,'Crispy Chicken Burger','Crispy chicken, slaw, pickles and garlic mayo.','11.00','piece',NULL,1,NULL,NULL),
(10,4,'Chicken Shawarma Wrap','Spiced chicken, garlic sauce, pickles and fries in flatbread.','7.00','piece','r2/menu/75c13dc960e021d0.jpg',1,NULL,NULL),
(11,4,'Falafel Wrap','Crispy falafel, vegetables, pickles and tahini sauce.','6.00','piece',NULL,1,NULL,NULL),
(12,5,'Shish Taouk Plate','Grilled chicken skewers with rice and garlic sauce.','14.00','plate',NULL,1,NULL,NULL),
(13,5,'Mixed Grill','Chicken and kafta skewers with grilled vegetables and pita.','19.00','plate',NULL,1,NULL,NULL),
(14,5,'Grilled Chicken Salad','Grilled chicken over mixed greens with lemon dressing.','10.00','bowl',NULL,1,NULL,NULL),
(15,5,'Margherita Pizza','Tomato sauce, mozzarella and basil.','10.00','piece','r2/menu/29a20da35d02373a.jpg',1,NULL,NULL),
(16,6,'Chocolate Brownie','Rich chocolate brownie with a soft center.','5.00','piece',NULL,1,NULL,NULL),
(17,6,'Baklava','Flaky pastry layered with nuts and sweet syrup.','4.00','portion',NULL,1,NULL,NULL),
(18,6,'Cheesecake','Creamy vanilla cheesecake on a biscuit base.','6.00','slice',NULL,1,NULL,NULL),
(19,4,'aaaa','asd','33.00','piece','837e1d4beedd15f7.jpg',1,NULL,NULL);

-- Table offers
DROP TABLE IF EXISTS `offers`;
CREATE TABLE `offers` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `title` varchar(150) NOT NULL,
  `description` text DEFAULT NULL,
  `image` varchar(100) DEFAULT NULL,
  `starts_at` datetime DEFAULT NULL,
  `ends_at` datetime DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `offers` (`id`,`title`,`description`,`image`,`starts_at`,`ends_at`,`is_active`,`sort_order`,`created_at`) VALUES
(1,'sdsd','sd','76b6d14c483cf8fe.jpg','2026-12-02 21:18:00','2026-12-26 21:18:00',1,0,'2026-12-02 21:18:36');

-- Table order_audits
DROP TABLE IF EXISTS `order_audits`;
CREATE TABLE `order_audits` (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `order_id` bigint(20) NOT NULL,
  `action` varchar(30) NOT NULL,
  `customer_name` varchar(120) NOT NULL,
  `customer_phone` varchar(40) NOT NULL,
  `order_type` enum('table','pickup','delivery') NOT NULL,
  `table_id` int(11) DEFAULT NULL,
  `status` varchar(30) NOT NULL,
  `total` decimal(10,2) NOT NULL,
  `snapshot` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`snapshot`)),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_order_audits_order_created` (`order_id`,`created_at`),
  KEY `idx_order_audits_phone_created` (`customer_phone`,`created_at`),
  CONSTRAINT `order_audits_ibfk_1` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `order_audits` (`id`,`order_id`,`action`,`customer_name`,`customer_phone`,`order_type`,`table_id`,`status`,`total`,`snapshot`,`created_at`) VALUES
('1','7','created','Guest','','table',NULL,'new','4.00','{\"items\":[{\"name\":\"Baklava\",\"quantity\":1,\"unit_price\":4,\"line_total\":4}],\"address\":null,\"note\":null}','2026-12-11 19:57:40'),
('2','8','created','Guest','','pickup',NULL,'new','19.00','{\"items\":[{\"name\":\"Mixed Grill\",\"quantity\":1,\"unit_price\":19,\"line_total\":19}],\"address\":null,\"note\":null}','2026-12-11 19:58:06'),
('3','9','created','dd','4444','pickup',NULL,'new','12.50','{\"items\":[{\"name\":\"Classic Burger\",\"quantity\":1,\"unit_price\":12.5,\"line_total\":12.5}],\"address\":null,\"note\":null}','2026-12-11 20:04:26'),
('4','10','created','sds','+9613456899','delivery',NULL,'new','47.00','{\"items\":[{\"name\":\"Shish Taouk Plate\",\"quantity\":1,\"unit_price\":14,\"line_total\":14},{\"name\":\"Mixed Grill\",\"quantity\":1,\"unit_price\":19,\"line_total\":19},{\"name\":\"Chocolate Brownie\",\"quantity\":2,\"unit_price\":5,\"line_total\":10},{\"name\":\"Baklava\",\"quantity\":1,\"unit_price\":4,\"line_total\":4}],\"address\":\"sdsdsd\",\"note\":null}','2026-12-13 22:08:30'),
('5','11','created','wew','70556442','delivery',NULL,'new','25.00','{\"items\":[{\"name\":\"Shish Taouk Plate\",\"quantity\":1,\"unit_price\":14,\"line_total\":14},{\"name\":\"Crispy Chicken Burger\",\"quantity\":1,\"unit_price\":11,\"line_total\":11}],\"address\":\"3443\",\"note\":null}','2026-12-13 22:10:23'),
('6','12','created','Guest','','pickup',NULL,'new','22.00','{\"items\":[{\"name\":\"Baklava\",\"quantity\":1,\"unit_price\":4,\"line_total\":4},{\"name\":\"Cheesecake\",\"quantity\":3,\"unit_price\":6,\"line_total\":18}],\"address\":null,\"note\":\"sds\"}','2026-12-19 20:10:50'),
('7','4','status_changed','Guest','','pickup',NULL,'delivered','5.00','{\"items\":[{\"name\":\"Chocolate Brownie\",\"quantity\":1,\"unit_price\":5,\"line_total\":5}],\"address\":null,\"note\":\"dsd\"}','2026-12-24 19:20:39');

-- Table order_items
DROP TABLE IF EXISTS `order_items`;
CREATE TABLE `order_items` (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `order_id` bigint(20) NOT NULL,
  `item_id` int(11) DEFAULT NULL,
  `item_name` varchar(150) NOT NULL,
  `quantity` int(11) NOT NULL,
  `unit_price` decimal(10,2) NOT NULL,
  `line_total` decimal(10,2) NOT NULL,
  `size_name` varchar(80) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `order_id` (`order_id`),
  KEY `item_id` (`item_id`),
  CONSTRAINT `order_items_ibfk_1` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `order_items_ibfk_2` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `order_items` (`id`,`order_id`,`item_id`,`item_name`,`quantity`,`unit_price`,`line_total`,`size_name`) VALUES
('1','1',NULL,'sdsd',2,'34.00','68.00',NULL),
('2','2',NULL,'sdsd',2,'34.00','68.00',NULL),
('3','3',NULL,'sdsd',1,'34.00','34.00',NULL),
('4','4',16,'Chocolate Brownie',1,'5.00','5.00',NULL),
('5','5',9,'Crispy Chicken Burger',1,'11.00','11.00',NULL),
('6','6',15,'Margherita Pizza',1,'10.00','10.00',NULL),
('7','7',17,'Baklava',1,'4.00','4.00',NULL),
('8','8',13,'Mixed Grill',1,'19.00','19.00',NULL),
('9','9',3,'Classic Burger',1,'12.50','12.50',NULL),
('10','10',12,'Shish Taouk Plate',1,'14.00','14.00',NULL),
('11','10',13,'Mixed Grill',1,'19.00','19.00',NULL),
('12','10',16,'Chocolate Brownie',2,'5.00','10.00',NULL),
('13','10',17,'Baklava',1,'4.00','4.00',NULL),
('14','11',12,'Shish Taouk Plate',1,'14.00','14.00',NULL),
('15','11',9,'Crispy Chicken Burger',1,'11.00','11.00',NULL),
('16','12',17,'Baklava',1,'4.00','4.00',NULL),
('17','12',18,'Cheesecake',3,'6.00','18.00',NULL);

-- Table orders
DROP TABLE IF EXISTS `orders`;
CREATE TABLE `orders` (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `table_id` int(11) DEFAULT NULL,
  `customer_name` varchar(120) NOT NULL,
  `customer_phone` varchar(40) NOT NULL,
  `order_type` enum('table','pickup','delivery') NOT NULL DEFAULT 'pickup',
  `address` varchar(255) DEFAULT NULL,
  `note` text DEFAULT NULL,
  `status` enum('new','accepted','preparing','ready','served','delivered','cancelled') NOT NULL DEFAULT 'new',
  `total` decimal(10,2) NOT NULL DEFAULT 0.00,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `ai_session_id` char(32) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_orders_status_created` (`status`,`created_at`),
  KEY `table_id` (`table_id`),
  CONSTRAINT `orders_ibfk_1` FOREIGN KEY (`table_id`) REFERENCES `dining_tables` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `orders` (`id`,`table_id`,`customer_name`,`customer_phone`,`order_type`,`address`,`note`,`status`,`total`,`created_at`,`ai_session_id`) VALUES
('1',NULL,'sds','+9614444000','table',NULL,'sdsd','delivered','68.00','2026-12-02 21:49:44',NULL),
('2',NULL,'mohamad sds dfdfdfdf','+9614444000','table',NULL,'sdsd','delivered','68.00','2026-12-02 21:59:00',NULL),
('3',NULL,'farouk ahmad hamze','+96170556442','delivery','sdsd','sdsd','cancelled','34.00','2026-12-03 09:07:15',NULL),
('4',NULL,'Guest','','pickup',NULL,'dsd','delivered','5.00','2026-12-08 19:22:26',NULL),
('5',1,'Guest','','table',NULL,NULL,'delivered','11.00','2026-12-08 19:24:03',NULL),
('6',NULL,'Guest','','table',NULL,'sdsd\nsddsd\nsdsds','served','10.00','2026-12-08 19:42:38',NULL),
('7',NULL,'Guest','','table',NULL,NULL,'new','4.00','2026-12-11 19:57:40',NULL),
('8',NULL,'Guest','','pickup',NULL,NULL,'new','19.00','2026-12-11 19:58:06',NULL),
('9',NULL,'dd','4444','pickup',NULL,NULL,'new','12.50','2026-12-11 20:04:26','5287349c9ae1c966defd7cb24a0472fd'),
('10',NULL,'sds','+9613456899','delivery','sdsdsd',NULL,'new','47.00','2026-12-13 22:08:30',NULL),
('11',NULL,'wew','70556442','delivery','3443',NULL,'new','25.00','2026-12-13 22:10:23','29d9c3b4b083f6c129583686286714ad'),
('12',NULL,'Guest','','pickup',NULL,'sds\nssdsd\ndsdsdsd','new','22.00','2026-12-19 20:10:50',NULL);

-- Table platform_migrations
DROP TABLE IF EXISTS `platform_migrations`;
CREATE TABLE `platform_migrations` (
  `name` varchar(255) NOT NULL,
  `checksum` char(64) NOT NULL,
  `applied_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `platform_migrations` (`name`,`checksum`,`applied_at`) VALUES
('001_external_items.sql','e7e99c7ff7011ef8d68121a79e685a88e52d07d154fbeadab3e681332e951f4a','2026-12-11 17:24:17'),
('002_served_order_status.sql','9777732d4dc4fa2e0557df792b7e31b7e5189249e84689fa993bce75be962293','2026-12-11 17:24:17'),
('003_email_outbox.sql','3a7319d9a3099fc11c6ed9006ec583c8125897d4211e50c426a0daa1b05a4e09','2026-12-11 18:07:33'),
('004_product_sizes.sql','86e94d6b660aa43a97ddae030e0d3edb8732284197f2efaa529f8931803fea5a','2026-12-11 18:31:19'),
('005_order_audits.sql','af2d17c44fbff0a3d3210f290974ea0c9a1e109073db2cefa4550849ca4f4ef3','2026-12-11 19:17:16'),
('006_ai_waiter.sql','8b047863a32ff792badf16b49fe0a56933eab0a3c2f4edbcfbe32b70bc393af1','2026-12-11 19:31:16'),
('007_menu_labels.sql','24f7878fbc0cfe4218f2f7f9426ccabb339a2d684bdbd14b75d806976d50fb02','2026-12-20 09:23:52');

-- Table settings
DROP TABLE IF EXISTS `settings`;
CREATE TABLE `settings` (
  `k` varchar(50) NOT NULL,
  `v` varchar(255) NOT NULL,
  PRIMARY KEY (`k`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `settings` (`k`,`v`) VALUES
('address_en','3443'),
('cat_1_name_ar','المشروبات'),
('color_accent',''),
('color_background',''),
('color_border',''),
('color_button_text',''),
('color_cart',''),
('color_heading',''),
('color_hero',''),
('color_hero_text',''),
('color_muted',''),
('color_primary',''),
('color_surface',''),
('color_text',''),
('contact_email','technotrends.lb@gmail.com'),
('contact_phone','70556442'),
('currency','$'),
('intro_ar','سلام'),
('intro_en','How are you'),
('name','My Restaurant'),
('name_ar','مطعمنا'),
('require_table_qr','0'),
('services_ar','أكل'),
('services_en','طعام'),
('theme_color','#97c3b3'),
('theme_preset','ocean'),
('whatsapp','96170556442');

SET FOREIGN_KEY_CHECKS=1;
