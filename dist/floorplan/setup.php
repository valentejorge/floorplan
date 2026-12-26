<?php
$NAME = 'floorplan';
$VERSION = '1.1.0';

function plugin_floorplan_install() {
    require_once(__DIR__ . '/install.php');
    return true;
}

function plugin_floorplan_uninstall() {
    require_once(__DIR__ . '/uninstall.php');
    return true;
}

function plugin_floorplan_menu() {
    global $plugins_menu, $pages_refs;

    $pages_refs['ms_floorplan'] = 'extensions/floorplan/ms_floorplan/ms_floorplan.php';

    if (isset($_SESSION['OCS']['profile'])) {
        $_SESSION['OCS']['profile']->addPage('ms_floorplan');
    }

    if (!isset($plugins_menu['Floorplan'])) {
        $plugins_menu['Floorplan'] = array(
            'NAME' => 'Floorplan CAD',
            'LINK' => 'ms_floorplan',
            'ICON' => 'fas fa-map'
        );
    }
}

$hook_menu['plugin_floorplan_menu'] = true;
?>
