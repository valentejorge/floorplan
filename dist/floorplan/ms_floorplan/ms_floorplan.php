<?php
// Define the base URL for the plugin assets dynamically
$plugin_dir = "extensions/floorplan/ms_floorplan";
$assets_dir = "$plugin_dir/assets";
?>
<style>
<?php
$css_file_path = __DIR__ . '/assets/style.css';
if (file_exists($css_file_path)) {
    echo file_get_contents($css_file_path);
}
?>
</style>
<div id="floorplan-root" style="height: calc(100vh - 90px); width: 100%; min-height: 500px; position: relative; display: flex; flex-direction: column; overflow: hidden; margin-bottom: 12px;">
  <!-- Mounted dynamically by frontend/src/template.js -->
</div>
<?php
$js_path = __DIR__ . '/assets/map-bundle.js';
$js_v = file_exists($js_path) ? filemtime($js_path) : time();
?>
<script type="module" src="<?php echo $assets_dir; ?>/map-bundle.js?v=<?php echo $js_v; ?>"></script>
<?php
require_once('footer.php');
?>
