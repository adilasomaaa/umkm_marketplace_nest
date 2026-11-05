-- Keranjang tamu (anonim) dihapus: keranjang kini milik customer yang login
DELETE FROM `Keranjang`;

-- Role customer
INSERT IGNORE INTO `Role` (`name`, `createdAt`, `updatedAt`) VALUES ('customer', NOW(3), NOW(3));

-- AlterTable
ALTER TABLE `Ulasan` ADD COLUMN `pesananItemId` INTEGER NULL,
    ADD COLUMN `userId` INTEGER NULL;

-- AlterTable
ALTER TABLE `Keranjang` DROP COLUMN `ipAdress`,
    DROP COLUMN `sessionExpired`,
    DROP COLUMN `tokenSession`,
    ADD COLUMN `userId` INTEGER NOT NULL;

-- CreateTable
CREATE TABLE `Pesanan` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kode` VARCHAR(191) NOT NULL,
    `userId` INTEGER NOT NULL,
    `tokoId` INTEGER NOT NULL,
    `total` INTEGER NOT NULL,
    `catatan` TEXT NULL,
    `status` ENUM('menunggu_pembayaran', 'dibayar', 'selesai', 'dibatalkan') NOT NULL DEFAULT 'menunggu_pembayaran',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Pesanan_kode_key`(`kode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PesananItem` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pesananId` INTEGER NOT NULL,
    `produkId` INTEGER NULL,
    `nama_produk` VARCHAR(191) NOT NULL,
    `thumbnail` VARCHAR(191) NULL,
    `harga` INTEGER NOT NULL,
    `quantiti` INTEGER NOT NULL,
    `subtotal` INTEGER NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `Ulasan_pesananItemId_key` ON `Ulasan`(`pesananItemId`);

-- AddForeignKey
ALTER TABLE `Ulasan` ADD CONSTRAINT `Ulasan_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Ulasan` ADD CONSTRAINT `Ulasan_pesananItemId_fkey` FOREIGN KEY (`pesananItemId`) REFERENCES `PesananItem`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Keranjang` ADD CONSTRAINT `Keranjang_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Pesanan` ADD CONSTRAINT `Pesanan_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Pesanan` ADD CONSTRAINT `Pesanan_tokoId_fkey` FOREIGN KEY (`tokoId`) REFERENCES `Toko`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PesananItem` ADD CONSTRAINT `PesananItem_pesananId_fkey` FOREIGN KEY (`pesananId`) REFERENCES `Pesanan`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PesananItem` ADD CONSTRAINT `PesananItem_produkId_fkey` FOREIGN KEY (`produkId`) REFERENCES `Produk`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

