.PHONY: help install dev build start typecheck lint test up down restart logs ps migrate migrate-deploy seed studio clean check-env

help: ## Hiện danh sách lệnh
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

check-env: ## Kiểm tra file .env
	@test -f .env || (echo "Thiếu .env — chạy: cp .env.example .env" && exit 1)

install: ## Cài dependencies
	npm install
	npx prisma generate

dev: check-env ## Chạy dev server (hot reload)
	npm run dev

build: ## Build TypeScript sang dist/
	npm run build

start: check-env ## Chạy production build
	npm start

typecheck: ## Kiểm tra kiểu TypeScript
	npm run typecheck

lint: ## Chạy ESLint
	npm run lint

test: ## Chạy integration test (cần PostgreSQL)
	npm test

up: check-env ## Build và khởi động api + postgres bằng Docker Compose
	docker compose up -d --build

down: ## Dừng các container (giữ volume)
	docker compose down

restart: down up ## Khởi động lại stack

logs: ## Xem log api
	docker compose logs -f api

ps: ## Xem trạng thái container
	docker compose ps

migrate: check-env ## Tạo & áp dụng migration mới (dev)
	npx prisma migrate dev

migrate-deploy: check-env ## Áp dụng migration có sẵn
	npx prisma migrate deploy

seed: check-env ## Seed dữ liệu mẫu
	npm run prisma:seed

studio: check-env ## Mở Prisma Studio
	npx prisma studio

clean: ## Xoá dist, coverage, node_modules
	rm -rf dist coverage node_modules
