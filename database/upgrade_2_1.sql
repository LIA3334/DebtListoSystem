-- DebtListo 2.1: additive, safe to re-run. Select your existing database first.
-- No existing records are modified. Back up before applying.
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
