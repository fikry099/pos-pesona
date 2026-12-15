-- AlterTable
ALTER TABLE `transaction` ADD COLUMN `ingredientsConsumedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `Ingredient` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `baseUnit` ENUM('GRAM', 'MILLILITER', 'PIECE') NOT NULL,
    `stock` DECIMAL(12, 3) NOT NULL DEFAULT 0,
    `minimumStock` DECIMAL(12, 3) NOT NULL DEFAULT 0,
    `averageUnitCost` DECIMAL(14, 4) NULL,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Ingredient_name_key`(`name`),
    INDEX `Ingredient_isArchived_name_idx`(`isArchived`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MenuRecipe` (
    `id` VARCHAR(191) NOT NULL,
    `productId` VARCHAR(191) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MenuRecipe_productId_key`(`productId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MenuRecipeIngredient` (
    `id` VARCHAR(191) NOT NULL,
    `recipeId` VARCHAR(191) NOT NULL,
    `ingredientId` VARCHAR(191) NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,

    INDEX `MenuRecipeIngredient_ingredientId_idx`(`ingredientId`),
    UNIQUE INDEX `MenuRecipeIngredient_recipeId_ingredientId_key`(`recipeId`, `ingredientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `IngredientPurchase` (
    `id` VARCHAR(191) NOT NULL,
    `purchaseNo` VARCHAR(191) NOT NULL,
    `supplierName` VARCHAR(150) NULL,
    `invoiceNo` VARCHAR(100) NULL,
    `note` TEXT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `totalCost` DECIMAL(14, 2) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `IngredientPurchase_purchaseNo_key`(`purchaseNo`),
    INDEX `IngredientPurchase_receivedAt_id_idx`(`receivedAt`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `IngredientPurchaseItem` (
    `id` VARCHAR(191) NOT NULL,
    `purchaseId` VARCHAR(191) NOT NULL,
    `ingredientId` VARCHAR(191) NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `purchaseUnit` ENUM('GRAM', 'KILOGRAM', 'MILLILITER', 'LITER', 'PIECE') NOT NULL,
    `baseQuantity` DECIMAL(12, 3) NOT NULL,
    `totalCost` DECIMAL(14, 2) NOT NULL,

    INDEX `IngredientPurchaseItem_ingredientId_purchaseId_idx`(`ingredientId`, `purchaseId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `IngredientMovement` (
    `id` VARCHAR(191) NOT NULL,
    `ingredientId` VARCHAR(191) NOT NULL,
    `type` ENUM('PURCHASE', 'RECIPE_CONSUMPTION', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT') NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `unitCost` DECIMAL(14, 4) NULL,
    `purchaseId` VARCHAR(191) NULL,
    `transactionId` VARCHAR(191) NULL,
    `note` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `IngredientMovement_ingredientId_createdAt_id_idx`(`ingredientId`, `createdAt`, `id`),
    INDEX `IngredientMovement_type_createdAt_idx`(`type`, `createdAt`),
    INDEX `IngredientMovement_transactionId_idx`(`transactionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `MenuRecipe` ADD CONSTRAINT `MenuRecipe_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MenuRecipeIngredient` ADD CONSTRAINT `MenuRecipeIngredient_recipeId_fkey` FOREIGN KEY (`recipeId`) REFERENCES `MenuRecipe`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MenuRecipeIngredient` ADD CONSTRAINT `MenuRecipeIngredient_ingredientId_fkey` FOREIGN KEY (`ingredientId`) REFERENCES `Ingredient`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IngredientPurchaseItem` ADD CONSTRAINT `IngredientPurchaseItem_purchaseId_fkey` FOREIGN KEY (`purchaseId`) REFERENCES `IngredientPurchase`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IngredientPurchaseItem` ADD CONSTRAINT `IngredientPurchaseItem_ingredientId_fkey` FOREIGN KEY (`ingredientId`) REFERENCES `Ingredient`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IngredientMovement` ADD CONSTRAINT `IngredientMovement_ingredientId_fkey` FOREIGN KEY (`ingredientId`) REFERENCES `Ingredient`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IngredientMovement` ADD CONSTRAINT `IngredientMovement_purchaseId_fkey` FOREIGN KEY (`purchaseId`) REFERENCES `IngredientPurchase`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IngredientMovement` ADD CONSTRAINT `IngredientMovement_transactionId_fkey` FOREIGN KEY (`transactionId`) REFERENCES `Transaction`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
