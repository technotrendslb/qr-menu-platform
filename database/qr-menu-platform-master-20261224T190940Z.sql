-- QR Menu Platform database backup
-- Database: qr_menu_master
-- Created: 2026-12-24T19:09:40.888Z

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS=0;
CREATE DATABASE IF NOT EXISTS `qr_menu_master` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `qr_menu_master`;

-- Table customers
DROP TABLE IF EXISTS `customers`;
CREATE TABLE `customers` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `restaurant` varchar(255) NOT NULL,
  `name` varchar(120) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `email` varchar(254) DEFAULT NULL,
  `slug` varchar(110) NOT NULL,
  `menu_url` text DEFAULT NULL,
  `admin_url` text DEFAULT NULL,
  `price` decimal(12,2) DEFAULT 60.00,
  `expires_at` date NOT NULL,
  `created_at` date DEFAULT curdate(),
  `menu_plan` varchar(20) NOT NULL DEFAULT 'ordering',
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `customers` (`id`,`restaurant`,`name`,`phone`,`email`,`slug`,`menu_url`,`admin_url`,`price`,`expires_at`,`created_at`,`menu_plan`) VALUES
(4,'My Restaurant','','96170556442','','menu-qr','http://localhost:3000/r/menu-qr/','http://localhost:3000/r/menu-qr/#/admin','119.00','2027-12-11','2026-12-11','ordering'),
(5,'hamzeh','mohamad','96170556442','mfhamze@gmail.com','hamzeh','http://localhost:3000/r/hamzeh/','http://localhost:3000/r/hamzeh/#/admin','59.00','2028-12-11','2026-12-11','deluxe');

-- Table database_registry
DROP TABLE IF EXISTS `database_registry`;
CREATE TABLE `database_registry` (
  `customer_id` int(11) NOT NULL,
  `db_name` varchar(64) NOT NULL,
  `db_user` varchar(32) NOT NULL,
  `db_password` varchar(128) NOT NULL,
  `admin_hash` varchar(255) NOT NULL,
  `token_secret` varchar(128) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'provisioning',
  `schema_version` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`customer_id`),
  UNIQUE KEY `db_name` (`db_name`),
  CONSTRAINT `database_registry_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `database_registry` (`customer_id`,`db_name`,`db_user`,`db_password`,`admin_hash`,`token_secret`,`status`,`schema_version`,`created_at`) VALUES
(4,'qr_tenant_4_e352a02b','qr_4_4331591c','16de47337024a3c96621dabafb190729eba1a60b3aeffe2792d232e5a9bc49a3','pbkdf2:e0332ea0bde9112e7a203660dccff17a:9b236ba5c95308b3939e8624927d786c5e69f0925c2774db1dffe4a1068e3f00','9e3e69d37c4d619ae96c1826bfb705d898966d3b524fc2343deb3b38f6e3b2f1f2efed406007dfb944b08fa4b7322905','active',7,'2026-12-11 17:24:17'),
(5,'qr_tenant_5_bd05e0f4','qr_5_26e2161c','4c0de335e5d5b14661eb31cef4827dda783e6e2b8f4d81387922c4a0884aa730','pbkdf2:2c7d0b067e940f623f966863e1d77bcb:a43071b0520812125d4d078ae90fffed53c5db1584dbe5e52c19bf2f3cfe6cfc','d1cc683018cad942cb23c441ab61ac2eecd9e475ac1fd41337c6ea8deb97ae4231a3f260e6ac934ff591462307c83e19','active',7,'2026-12-11 17:55:03');

-- Table email_branding
DROP TABLE IF EXISTS `email_branding`;
CREATE TABLE `email_branding` (
  `customer_id` int(11) NOT NULL,
  `display_name` varchar(120) DEFAULT NULL,
  `reply_to` varchar(254) DEFAULT NULL,
  `accent` char(7) DEFAULT '#183f32',
  `footer` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`customer_id`),
  CONSTRAINT `email_branding_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table email_logs
DROP TABLE IF EXISTS `email_logs`;
CREATE TABLE `email_logs` (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `queue_id` bigint(20) NOT NULL,
  `customer_id` int(11) DEFAULT NULL,
  `outcome` varchar(24) NOT NULL,
  `error_code` varchar(120) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_email_logs_rate` (`created_at`),
  KEY `idx_email_logs_tenant` (`customer_id`,`created_at`),
  KEY `queue_id` (`queue_id`),
  CONSTRAINT `email_logs_ibfk_1` FOREIGN KEY (`queue_id`) REFERENCES `email_queue` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `email_logs` (`id`,`queue_id`,`customer_id`,`outcome`,`error_code`,`created_at`) VALUES
('1','1',4,'sent',NULL,'2026-12-11 16:34:33'),
('2','2',4,'sent',NULL,'2026-12-11 16:34:43'),
('3','3',5,'sent',NULL,'2026-12-11 16:35:31'),
('4','4',5,'sent',NULL,'2026-12-11 17:09:25'),
('5','5',4,'sent',NULL,'2026-12-11 17:58:07'),
('6','6',4,'sent',NULL,'2026-12-13 20:08:36'),
('7','7',4,'sent',NULL,'2026-12-20 07:37:01'),
('15','16',5,'sent',NULL,'2026-12-24 15:58:47'),
('16','17',5,'sent',NULL,'2026-12-24 16:18:45');

-- Table email_oauth_states
DROP TABLE IF EXISTS `email_oauth_states`;
CREATE TABLE `email_oauth_states` (
  `state_hash` char(64) NOT NULL,
  `browser_hash` char(64) NOT NULL,
  `verifier_cipher` text NOT NULL,
  `expires_at` datetime NOT NULL,
  PRIMARY KEY (`state_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table email_queue
DROP TABLE IF EXISTS `email_queue`;
CREATE TABLE `email_queue` (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `customer_id` int(11) DEFAULT NULL,
  `event_type` varchar(40) NOT NULL,
  `dedupe_key` varchar(190) NOT NULL,
  `recipient` varchar(254) NOT NULL,
  `payload_cipher` mediumtext NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'pending',
  `attempts` int(11) NOT NULL DEFAULT 0,
  `available_at` datetime DEFAULT current_timestamp(),
  `expires_at` datetime NOT NULL,
  `last_error` varchar(255) DEFAULT NULL,
  `gmail_id` varchar(160) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `sent_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `dedupe_key` (`dedupe_key`),
  KEY `idx_email_queue_ready` (`status`,`available_at`),
  KEY `idx_email_queue_tenant` (`customer_id`,`created_at`),
  CONSTRAINT `email_queue_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `email_queue` (`id`,`customer_id`,`event_type`,`dedupe_key`,`recipient`,`payload_cipher`,`status`,`attempts`,`available_at`,`expires_at`,`last_error`,`gmail_id`,`created_at`,`sent_at`) VALUES
('1',4,'test','test:5adc0b92-c217-4e71-a826-b20016c6d5dc','jamilabd@gmail.com','','sent',1,'2026-12-11 16:34:33','2026-12-12 16:34:31',NULL,'1a265f4617e6131d','2026-12-11 16:34:31','2026-12-11 16:34:33'),
('2',4,'test','test:4a37752b-d4c3-4d33-8b79-4b45f0d687cc','jamilabd@gmail.com','','sent',1,'2026-12-11 16:34:43','2026-12-12 16:34:34',NULL,'1a265f4894758bc4','2026-12-11 16:34:34','2026-12-11 16:34:43'),
('3',5,'test','test:4e553eaf-b1d6-4dcc-9828-f837d929f902','mfhamze@gmail.com','','sent',1,'2026-12-11 16:35:31','2026-12-12 16:35:29',NULL,'1a265f545813d17c','2026-12-11 16:35:29','2026-12-11 16:35:31'),
('4',5,'login_credentials','login:5:61e4a22f-2838-4930-a5d1-537d66c24c8a','mfhamze@gmail.com','','sent',1,'2026-12-11 17:09:24','2026-12-11 18:09:23',NULL,'1a266144ac9e70a2','2026-12-11 17:09:23','2026-12-11 17:09:25'),
('5',4,'order_confirmation','outbox:4:1','Mfhamze@gmail.com','','sent',1,'2026-12-11 17:58:07','2026-12-12 17:58:07',NULL,'1a26640e205fac32','2026-12-11 17:58:07','2026-12-11 17:58:07'),
('6',4,'order_confirmation','outbox:4:2','334@gmail.com','','sent',1,'2026-12-13 20:08:35','2026-12-14 20:08:35',NULL,'1a2710574c6782d6','2026-12-13 20:08:35','2026-12-13 20:08:36'),
('7',4,'order_confirmation','outbox:4:3','mfhamze@gmail.com','','sent',1,'2026-12-20 07:37:01','2026-12-20 18:11:01',NULL,'1a29261e88c290b8','2026-12-19 18:11:01','2026-12-20 07:37:01'),
('10',5,'renewal','renewal:5:2028-12-11','mfhamze@gmail.com','','expired',0,'2026-12-21 09:58:10','2026-12-22 09:58:10',NULL,NULL,'2026-12-21 09:58:10',NULL),
('16',5,'activation','restore:5:a5318909-773e-47d8-b3f6-ceecea97116f','mfhamze@gmail.com','','sent',1,'2026-12-24 15:58:46','2026-12-25 15:58:45',NULL,'1a2a8c6b365e44c8','2026-12-24 15:58:45','2026-12-24 15:58:47'),
('17',5,'activation','restore:5:b693fff1-05d6-408d-9c84-fa46b05a0f7c','mfhamze@gmail.com','','sent',1,'2026-12-24 16:18:44','2026-12-25 16:18:44',NULL,'1a2a8d8fd07cd5ae','2026-12-24 16:18:44','2026-12-24 16:18:45');

-- Table email_request_limits
DROP TABLE IF EXISTS `email_request_limits`;
CREATE TABLE `email_request_limits` (
  `bucket_hash` char(64) NOT NULL,
  `window_start` datetime NOT NULL,
  `hits` int(11) NOT NULL DEFAULT 1,
  PRIMARY KEY (`bucket_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `email_request_limits` (`bucket_hash`,`window_start`,`hits`) VALUES
('4315736217cb6d2a86aa52d8a36d8664a1fecbf6bd45919513b32a8ef67b0d9a','2026-12-11 16:47:36',1);

-- Table email_service
DROP TABLE IF EXISTS `email_service`;
CREATE TABLE `email_service` (
  `id` tinyint(4) NOT NULL,
  `settings` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`settings`)),
  `refresh_cipher` text DEFAULT NULL,
  `access_cipher` text DEFAULT NULL,
  `access_expires` datetime DEFAULT NULL,
  `auth_status` varchar(30) NOT NULL DEFAULT 'not_connected',
  `auth_error` varchar(255) DEFAULT NULL,
  `last_attempt` datetime DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `email_service` (`id`,`settings`,`refresh_cipher`,`access_cipher`,`access_expires`,`auth_status`,`auth_error`,`last_attempt`,`updated_at`) VALUES
(1,'{\"enabled\": true, \"sender_email\": \"mfhamze@gmail.com\", \"display_name\": \"ScanQR\", \"admin_email\": \"\", \"per_minute\": 6, \"per_tenant_hour\": 60}','p0WYtwFQY1yWUmBv.owpahHghwgFXKUYTmaEWXg.HtnTO-mPMhfqDvGOATN8wBufquVY_HhiqKNB2j2OqGPVu2R2-RY__KNrE09eagdMyCapXmD8VhdPhgYMS0aLDZnZrY_o2885ZE1galEze09lG-S4dcbR3fxMKrVmAaikIu3Z6v-kYSWPRXwyJjqo-OdB-bHapvtuVic0ZTQZCbrz','xDQN8NzVpR9TBGSJ.Wk-eKWcKN0WytPX3ZSEOpg.WWaYcqJ5fjnS8xXGWoB261GsZf5EclEb2Kj0nx-5cG6aGrKTSZymw5HFLn_2-czWdBebH03hvhAbsy8uu-s1PzRrZ9xF5b_r8t3kH2chKIy03ySlFIjLAbhuty_2VBWBwSmbiItShTjLMylRsiDnpyUMVmz8uityhIET2GiDF5DsnHH-w45-Oo2Od-yJ1KdTsATXZPY3zsU3KpcRO76uVnj1_Fs0sT09IXnwLtj5NePrfrT9LEKYWoKQClU-PXwQafJ5XnF1mOPHiiJrciQp30LIPaOSLFeXg4oFEO5zcmTIElgD8FSbrmIkZrzX7JA72mLD9WV9tOYvpe-1cG_uFA','2026-12-24 20:03:50','connected',NULL,'2026-12-24 16:18:44','2026-12-24 21:04:51');

-- Table expense_bills
DROP TABLE IF EXISTS `expense_bills`;
CREATE TABLE `expense_bills` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `title` varchar(150) NOT NULL,
  `category` varchar(60) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `due_at` date NOT NULL,
  `status` varchar(12) NOT NULL DEFAULT 'pending',
  `last_paid_at` date DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_bills_due` (`status`,`due_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table expenses
DROP TABLE IF EXISTS `expenses`;
CREATE TABLE `expenses` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `title` varchar(150) NOT NULL,
  `category` varchar(60) DEFAULT NULL,
  `amount` decimal(12,2) NOT NULL,
  `spent_at` date DEFAULT curdate(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `expenses` (`id`,`title`,`category`,`amount`,`spent_at`) VALUES
(1,'sd','Domain','33.00','2026-12-10');

-- Table leads
DROP TABLE IF EXISTS `leads`;
CREATE TABLE `leads` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(120) DEFAULT NULL,
  `phone` varchar(40) DEFAULT NULL,
  `message` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `leads` (`id`,`name`,`phone`,`message`,`created_at`) VALUES
(1,'ddd','70556442','sss','2026-12-10 21:04:48'),
(2,'sdsd','+96170556442','sssssssss','2026-12-11 18:29:17');

-- Table menu_plans
DROP TABLE IF EXISTS `menu_plans`;
CREATE TABLE `menu_plans` (
  `code` varchar(20) NOT NULL,
  `name` varchar(80) NOT NULL,
  `description` varchar(500) NOT NULL,
  `annual_price` decimal(12,2) NOT NULL,
  `sort_order` int(11) NOT NULL,
  `features` text DEFAULT NULL,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `menu_plans` (`code`,`name`,`description`,`annual_price`,`sort_order`,`features`) VALUES
('deluxe','Deluxe','A stunning digital menu fully customizable with your logo, brand colors, and unique visual identity, designed to showcase your business and elevate the customer experience without online ordering.','89.00',2,NULL),
('ordering','Ordering','The complete menu with table QR codes, in-app orders and WhatsApp ordering.','119.00',3,NULL),
('simple','Simple','A clean, text-first QR menu with categories, item labels and size prices. No online ordering.','59.00',1,NULL);

-- Table password_reset_tokens
DROP TABLE IF EXISTS `password_reset_tokens`;
CREATE TABLE `password_reset_tokens` (
  `token_hash` char(64) NOT NULL,
  `customer_id` int(11) NOT NULL,
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  PRIMARY KEY (`token_hash`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `password_reset_tokens_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table payments
DROP TABLE IF EXISTS `payments`;
CREATE TABLE `payments` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `customer_id` int(11) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `method` varchar(40) DEFAULT NULL,
  `note` text DEFAULT NULL,
  `period_end` date DEFAULT NULL,
  `paid_at` date DEFAULT curdate(),
  PRIMARY KEY (`id`),
  KEY `fk_payments_customer` (`customer_id`),
  CONSTRAINT `fk_payments_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `payments` (`id`,`customer_id`,`amount`,`method`,`note`,`period_end`,`paid_at`) VALUES
(6,5,'60.00','cash','First year','2027-12-11','2026-12-11'),
(8,5,'59.00','cash','Yearly renewal','2028-12-11','2026-12-21');

-- Table platform_auth
DROP TABLE IF EXISTS `platform_auth`;
CREATE TABLE `platform_auth` (
  `id` tinyint(4) NOT NULL,
  `admin_hash` varchar(255) DEFAULT NULL,
  `session_version` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `platform_auth` (`id`,`admin_hash`,`session_version`) VALUES
(1,NULL,0);

-- Table platform_imports
DROP TABLE IF EXISTS `platform_imports`;
CREATE TABLE `platform_imports` (
  `name` varchar(100) NOT NULL,
  `imported_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `platform_imports` (`name`,`imported_at`) VALUES
('sqlite-central-v1','2026-12-11 17:21:04');

-- Table platform_settings
DROP TABLE IF EXISTS `platform_settings`;
CREATE TABLE `platform_settings` (
  `id` tinyint(4) NOT NULL,
  `settings` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`settings`)),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO `platform_settings` (`id`,`settings`,`updated_at`) VALUES
(1,'{\"mobile_phone\": \"\", \"whatsapp_number\": \"96176765054\", \"logo_url\": \"\"}','2026-12-20 19:06:37');

-- Table superadmin_password_reset_tokens
DROP TABLE IF EXISTS `superadmin_password_reset_tokens`;
CREATE TABLE `superadmin_password_reset_tokens` (
  `token_hash` char(64) NOT NULL,
  `recipient` varchar(254) NOT NULL,
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  PRIMARY KEY (`token_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS=1;
