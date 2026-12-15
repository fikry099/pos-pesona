UPDATE `Product`
SET `description` = 'Nasi, ayam geprek, sambal pilihan, dan es teh manis.'
WHERE LOWER(`name`) LIKE '%nasi%'
  AND LOWER(`name`) LIKE '%ayam%'
  AND LOWER(`name`) LIKE '%es teh%';
