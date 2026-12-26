.PHONY: test test-backend test-frontend test-e2e lint lint-php lint-js build package check

PHP ?= php -d extension=pdo_mysql
PHPUNIT ?= $(PHP) phpunit.phar

test: test-backend test-frontend

test-backend:
	$(PHPUNIT)

test-frontend:
	npm --prefix frontend test

test-e2e:
	npm --prefix frontend run test:e2e

lint: lint-php lint-js

lint-php:
	@find dist/floorplan tests -name '*.php' -print0 | xargs -0 -n1 php -l

lint-js:
	npm --prefix frontend run lint

build:
	npm --prefix frontend run build

package: build
	bash scripts/package-ocs.sh

check: lint test build
