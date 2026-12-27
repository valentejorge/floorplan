#!/bin/bash
set -e

# Local development helper for the companion OCS Inventory Docker stack:
#   https://github.com/valentejorge/ocsinventory-docker-dev
#
# Note: When running the companion Docker stack with the default bind mount,
# `make build` updates `dist/floorplan/ms_floorplan/assets/` live inside the
# container automatically. Use this script when deploying into a non-mounted
# `ocsinventory-server` container instance.

echo "Building frontend production bundle..."
npm --prefix frontend run build

echo "Deploying dist/floorplan/ to Docker container 'ocsinventory-server'..."
tar -cf - -C dist/floorplan . | docker exec -i ocsinventory-server tar -xf - -C /usr/share/ocsinventory-reports/ocsreports/extensions/floorplan/

echo "Deployment complete. Refresh OCS Inventory in your browser."
