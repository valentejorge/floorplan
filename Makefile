.PHONY: test test-backend test-frontend lint lint-php lint-js build check

PHP ?= php -d extension=pdo_mysql
PHPUNIT ?= $(PHP) phpunit.phar

test: test-backend test-frontend

test-backend:
	$(PHPUNIT)

test-frontend:
	npm --prefix frontend test

lint: lint-php lint-js

lint-php:
	@find dist/floorplan tests -name '*.php' -print0 | xargs -0 -n1 php -l

lint-js:
	npm --prefix frontend run lint

build:
	npm --prefix frontend run build

check: lint test build
