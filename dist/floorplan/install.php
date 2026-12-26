<?php
function extension_install_floorplan() {
    $commonObject = new ExtensionCommon;

    // Drop legacy tables if they exist
    $commonObject->sqlQuery("DROP TABLE IF EXISTS `plugin_floorplan_objects`");
    $commonObject->sqlQuery("DROP TABLE IF EXISTS `plugin_floorplan_rooms`");
    $commonObject->sqlQuery("DROP TABLE IF EXISTS `plugin_floorplan_floors`");
    $commonObject->sqlQuery("DROP TABLE IF EXISTS `plugin_floorplan_buildings`");

    // 1. Locations tree (building -> floor -> room)
    $commonObject->sqlQuery("
    CREATE TABLE IF NOT EXISTS `plugin_floorplan_locations` (
      `id` int(11) NOT NULL AUTO_INCREMENT,
      `parent_id` int(11) DEFAULT NULL,
      `type` enum('building','floor','room') NOT NULL,
      `name` varchar(255) NOT NULL,
      `sequence` int(11) NOT NULL DEFAULT '0',
      PRIMARY KEY (`id`),
      KEY `parent_id` (`parent_id`),
      CONSTRAINT `fk_fp_loc_parent` FOREIGN KEY (`parent_id`) REFERENCES `plugin_floorplan_locations` (`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ");

    // 2. Spatial hardware placement (one physical machine belongs to at most one room)
    $commonObject->sqlQuery("
    CREATE TABLE IF NOT EXISTS `plugin_floorplan_assets` (
      `id` int(11) NOT NULL AUTO_INCREMENT,
      `room_id` int(11) NOT NULL,
      `hardware_id` int(11) NOT NULL,
      `pos_x` float NOT NULL,
      `pos_y` float NOT NULL,
      `rotation` float NOT NULL DEFAULT '0',
      PRIMARY KEY (`id`),
      KEY `room_id` (`room_id`),
      UNIQUE KEY `uq_fp_assets_hardware` (`hardware_id`),
      CONSTRAINT `fk_fp_assets_room` FOREIGN KEY (`room_id`) REFERENCES `plugin_floorplan_locations` (`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ");

    // 3. Room architecture JSON (LONGTEXT to support dense office layouts) and thumbnail
    $commonObject->sqlQuery("
    CREATE TABLE IF NOT EXISTS `plugin_floorplan_rooms_data` (
      `room_id` int(11) NOT NULL,
      `canvas_width` int(11) NOT NULL DEFAULT '1200',
      `canvas_height` int(11) NOT NULL DEFAULT '800',
      `architecture_payload` LONGTEXT,
      `thumbnail` LONGTEXT DEFAULT NULL,
      PRIMARY KEY (`room_id`),
      CONSTRAINT `fk_fp_rooms_data_room` FOREIGN KEY (`room_id`) REFERENCES `plugin_floorplan_locations` (`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ");

    // 4. Immutable revision history (Time Travel audit log)
    $commonObject->sqlQuery("
    CREATE TABLE IF NOT EXISTS `plugin_floorplan_revisions` (
      `id` int(11) NOT NULL AUTO_INCREMENT,
      `room_id` int(11) NOT NULL,
      `user_id` varchar(255) NOT NULL DEFAULT 'system',
      `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
      `map_snapshot` LONGTEXT NOT NULL,
      PRIMARY KEY (`id`),
      KEY `idx_rev_room` (`room_id`, `created_at`),
      CONSTRAINT `fk_fp_revisions_room` FOREIGN KEY (`room_id`) REFERENCES `plugin_floorplan_locations` (`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ");

    // Register OCS URL routing
    $urlsXmlPath = __DIR__ . '/../../config/urls.xml';
    if (file_exists($urlsXmlPath)) {
        $urlsXml = file_get_contents($urlsXmlPath);
        if (strpos($urlsXml, 'key="ms_floorplan"') === false) {
            $urlsXml = str_replace('</urls>', "    <url key=\"ms_floorplan\">\n        <value>floorplan</value>\n        <directory>ms_floorplan</directory>\n    </url>\n</urls>", $urlsXml);
            file_put_contents($urlsXmlPath, $urlsXml);
        }
    }

    // Grant access to Super Admin and Admin profiles
    foreach (['sadmin.xml', 'admin.xml'] as $profileFile) {
        $profilePath = __DIR__ . '/../../config/profiles/' . $profileFile;
        if (file_exists($profilePath)) {
            $xml = file_get_contents($profilePath);
            if (strpos($xml, '<page>ms_floorplan</page>') === false) {
                $xml = str_replace('</pages>', "    <page>ms_floorplan</page>\n  </pages>", $xml);
                file_put_contents($profilePath, $xml);
            }
        }
    }

    return true;
}

function extension_delete_floorplan() {
    $commonObject = new ExtensionCommon;
    $commonObject->sqlQuery("DROP TABLE IF EXISTS `plugin_floorplan_revisions`");
    $commonObject->sqlQuery("DROP TABLE IF EXISTS `plugin_floorplan_rooms_data`");
    $commonObject->sqlQuery("DROP TABLE IF EXISTS `plugin_floorplan_assets`");
    $commonObject->sqlQuery("DROP TABLE IF EXISTS `plugin_floorplan_locations`");

    $mainSectionsDir = __DIR__ . '/../../plugins/main_sections/ms_floorplan';
    if (file_exists($mainSectionsDir . '/ms_floorplan.php')) {
        unlink($mainSectionsDir . '/ms_floorplan.php');
    }
    if (is_dir($mainSectionsDir)) {
        @rmdir($mainSectionsDir);
    }
    return true;
}

function extension_upgrade_floorplan() {
    $commonObject = new ExtensionCommon;

    // Upgrade architecture_payload to LONGTEXT
    $commonObject->sqlQuery("ALTER TABLE `plugin_floorplan_rooms_data` MODIFY COLUMN `architecture_payload` LONGTEXT");

    // Deduplicate any legacy duplicate hardware placements (keep latest id)
    $commonObject->sqlQuery("
        DELETE a1 FROM `plugin_floorplan_assets` a1
        INNER JOIN `plugin_floorplan_assets` a2
            ON a1.hardware_id = a2.hardware_id AND a1.id < a2.id
    ");

    // Create revisions table if upgrading from v1.0
    $commonObject->sqlQuery("
    CREATE TABLE IF NOT EXISTS `plugin_floorplan_revisions` (
      `id` int(11) NOT NULL AUTO_INCREMENT,
      `room_id` int(11) NOT NULL,
      `user_id` varchar(255) NOT NULL DEFAULT 'system',
      `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
      `map_snapshot` LONGTEXT NOT NULL,
      PRIMARY KEY (`id`),
      KEY `idx_rev_room` (`room_id`, `created_at`),
      CONSTRAINT `fk_fp_revisions_room` FOREIGN KEY (`room_id`) REFERENCES `plugin_floorplan_locations` (`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ");

    return true;
}
?>
