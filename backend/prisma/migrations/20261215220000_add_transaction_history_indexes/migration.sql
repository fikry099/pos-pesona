CREATE INDEX `Transaction_createdAt_id_idx`
ON `Transaction`(`createdAt`, `id`);

CREATE INDEX `Transaction_status_createdAt_idx`
ON `Transaction`(`status`, `createdAt`);

CREATE INDEX `Transaction_orderSource_createdAt_idx`
ON `Transaction`(`orderSource`, `createdAt`);
