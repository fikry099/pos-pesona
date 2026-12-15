ALTER TABLE `Product`
  ADD COLUMN `description` TEXT NULL,
  ADD COLUMN `imageUrl` VARCHAR(191) NULL;

UPDATE `Product`
SET `imageUrl` = CASE
  WHEN LOWER(`name`) LIKE '%campur%' THEN '/paket-campur.png'
  WHEN LOWER(`name`) LIKE '%paket%'
    OR (LOWER(`name`) LIKE '%nasi%' AND LOWER(`name`) LIKE '%ayam%') THEN '/paket-lengkap.png'
  WHEN LOWER(`name`) LIKE '%es teh%' OR LOWER(`name`) LIKE '%teh%' THEN '/es-teh.png'
  WHEN LOWER(`name`) LIKE '%ayam%' OR LOWER(`name`) LIKE '%geprek%' THEN '/ayam-saja.png'
  WHEN LOWER(`name`) LIKE '%nasi%' THEN '/nasi.png'
  ELSE NULL
END
WHERE `imageUrl` IS NULL;

UPDATE `Product`
SET `description` = CASE
  WHEN LOWER(`category`) = 'minuman' THEN 'Es teh manis segar pelepas dahaga.'
  WHEN LOWER(`category`) = 'pendamping' THEN 'Nasi putih pulen hangat porsi pas.'
  WHEN LOWER(`name`) LIKE '%campur%' THEN 'Nasi, ayam, sayur, dan mi dalam satu paket.'
  WHEN LOWER(`name`) LIKE '%ayam%' OR LOWER(`name`) LIKE '%geprek%' THEN 'Ayam geprek crispy dengan sambal pilihan.'
  ELSE NULL
END
WHERE `description` IS NULL;
