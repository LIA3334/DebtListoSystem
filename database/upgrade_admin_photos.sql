-- Admin profile photos: additive migration; select your existing database first.
CREATE TABLE IF NOT EXISTS admin_photos (
 user_id INT PRIMARY KEY, mime_type VARCHAR(30) NOT NULL,
 image_data MEDIUMBLOB NOT NULL, image_version CHAR(64) NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
