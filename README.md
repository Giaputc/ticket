# Layered REST API — TypeScript + Node.js

REST API xây theo **Layered Architecture** với Prisma + SQL thuần, Zod, Custom Error / Error Middleware, DTO & Response Mapper, JWT Access/Refresh + RBAC, Docker Compose và Makefile.

## Yêu cầu

- Node.js >= 20, npm
- Docker + Docker Compose (để chạy PostgreSQL/API trong container)
- Make (tuỳ chọn, để dùng shortcut)

## Bắt đầu nhanh

```bash
cp .env.example .env
make install          # npm install + prisma generate
make up               # docker compose up -d --build (api + postgres)
make seed             # seed admin@example.com / Admin@12345, user@example.com / User@12345
```

API: `http://localhost:3000` · Healthcheck: `GET /health` · Swagger chưa tích hợp, xem bảng endpoint bên dưới.

Chạy local không dùng Docker cho API (PostgreSQL vẫn chạy qua `make up`):

```bash
make migrate          # tạo & áp dụng migration
make dev              # tsx watch
```

## Tổ chức code (Module-based + Layered Architecture)

Mỗi feature nằm trong `src/modules/<feature>/`, bên trong vẫn phân lớp rõ ràng `routes → controller → service → repository`; phần dùng chung nằm ở `src/common/` và `src/config/`.

```
src/
├── config/                     # env (Zod), prisma, logger
├── common/
│   ├── errors/AppError.ts      # AppError + các subclass
│   ├── middlewares/            # asyncHandler, validate, error, notFound
│   ├── types/                  # Express augmentation, auth types
│   └── utils/                  # password, token, response, request
├── modules/
│   ├── auth/                   # auth.{dto,service,controller,routes}.ts
│   │   ├── refresh-token.repository.ts
│   │   ├── middlewares/        # authenticate, authorize
│   │   └── index.ts            # barrel export
│   ├── users/                  # user.{dto,repository,service,controller,routes}.ts + index.ts
│   └── tasks/                  # task.{dto,repository,service,controller,routes}.ts + index.ts
├── routes.ts                   # mount các module router + /health
├── app.ts                      # tạo Express app (dễ test)
└── server.ts                   # bootstrap + graceful shutdown
```

```
Request
  └─ routes.ts → modules/<feature>/*.routes.ts   validate + authenticate + authorize
       └─ *.controller.ts   đọc req.validated / req.user, gọi service, map response
            └─ *.service.ts   business logic, kiểm tra ownership, transaction
                 └─ *.repository.ts   Prisma CRUD + $queryRaw / $executeRaw (SQL thuần)
                      └─ PostgreSQL
```

| Thành phần | Vị trí | Vai trò |
|---|---|---|
| Custom Error | `src/common/errors/AppError.ts` | `AppError` + `BadRequestError`, `ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError` |
| Error Middleware | `src/common/middlewares/error.ts` | Xử lý tập trung `AppError`, `ZodError` → 400 kèm `details`, lỗi JWT → 401, Prisma `P2002` → 409 / `P2025` → 404, còn lại → 500 |
| Async Handler | `src/common/middlewares/asyncHandler.ts` | Chuyển lỗi async sang error middleware |
| Zod Validation | `src/common/middlewares/validate.ts`, `src/modules/*/*.dto.ts` | Parse `body/query/params`, ghi vào `req.validated` |
| DTO / Mapper | `src/modules/*/*.dto.ts` | Schema Zod + `toUserResponse`, `toTaskResponse` — loại bỏ `passwordHash` |
| Auth / AuthZ | `src/modules/auth/middlewares/` | JWT Bearer + load user từ DB (role mới nhất), RBAC `USER`/`ADMIN` |

**Prisma + SQL thuần**: CRUD thông thường dùng Prisma type-safe (`src/modules/*/*.repository.ts`); `TaskRepository.searchWithRawSql()` (ILIKE + phân trang) và `TaskRepository.findStatsWithRawSql()` (GROUP BY) dùng `prisma.$queryRaw` với `Prisma.sql` để tham số hoá, tránh SQL injection.

Các file chuẩn khác: `.dockerignore`, `.editorconfig`, `eslint.config.mjs`, `vitest.config.mts`, `.github/workflows/ci.yml`.

**Response format**:

```json
{ "success": true, "data": { } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Validation failed", "details": [] } }
```

## Auth & phân quyền

- `argon2id` hash mật khẩu; đăng ký luôn tạo role `USER`.
- Access token JWT (15m) gửi qua `Authorization: Bearer <token>`; `authenticate` verify chữ ký rồi load user từ DB để lấy role hiện tại.
- Refresh token JWT (7d, có `jti`) được lưu dưới dạng **SHA-256 hash** trong bảng `refresh_tokens`; khi refresh sẽ **rotate** (thu hồi cũ + cấp mới trong transaction), logout thu hồi token.
- RBAC: `USER` chỉ thao tác dữ liệu của mình; `ADMIN` xem/quản lý toàn bộ. `authorize('ADMIN')` ở route + kiểm tra ownership ở service.

## Endpoints

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/health` | public | Healthcheck |
| POST | `/api/v1/auth/register` | public | Đăng ký (`email`, `name`, `password`) |
| POST | `/api/v1/auth/login` | public | Đăng nhập → `accessToken`, `refreshToken` |
| POST | `/api/v1/auth/refresh` | public | Đổi refresh token (rotate) |
| POST | `/api/v1/auth/logout` | Bearer | Thu hồi refresh token (`{ refreshToken }`) |
| GET | `/api/v1/auth/me` | Bearer | Thông tin tài khoản hiện tại |
| GET | `/api/v1/users` | ADMIN | Danh sách user (`?page=&limit=`) |
| GET | `/api/v1/users/:id` | ADMIN hoặc chính mình | Chi tiết user |
| PATCH | `/api/v1/users/:id` | ADMIN hoặc chính mình | Cập nhật (`name`, `email`, `password`; `role` chỉ ADMIN) |
| DELETE | `/api/v1/users/:id` | ADMIN | Xoá user (không self-delete) |
| GET | `/api/v1/tasks` | Bearer | Danh sách task (`?page=&limit=&status=&q=`; `q` dùng SQL thuần) |
| GET | `/api/v1/tasks/stats` | Bearer | Thống kê theo status (SQL thuần `GROUP BY`) |
| POST | `/api/v1/tasks` | Bearer | Tạo task (`title`, `description?`, `status?`) |
| GET | `/api/v1/tasks/:id` | owner hoặc ADMIN | Chi tiết task |
| PATCH | `/api/v1/tasks/:id` | owner hoặc ADMIN | Cập nhật task |
| DELETE | `/api/v1/tasks/:id` | owner hoặc ADMIN | Xoá task |

### Ví dụ curl

```bash
# Đăng ký & đăng nhập
curl -s -X POST http://localhost:3000/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@example.com","name":"Alice","password":"Password@123"}'

curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"Admin@12345"}'

# Gọi endpoint cần xác thực
TOKEN="<accessToken từ login>"
curl -s -X POST http://localhost:3000/api/v1/tasks \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Write docs","description":"README","status":"TODO"}'

curl -s "http://localhost:3000/api/v1/tasks?q=docs&page=1&limit=10" \
  -H "Authorization: Bearer $TOKEN"
```

## Makefile

Chạy `make help` để xem tất cả. Các lệnh chính:

| Lệnh | Mô tả |
|---|---|
| `make install` | Cài dependencies + generate Prisma Client |
| `make dev` | Dev server hot reload |
| `make build` / `make start` | Build / chạy production |
| `make typecheck` / `make lint` | Kiểm tra kiểu / ESLint |
| `make test` | Integration test (Vitest + Supertest, cần PostgreSQL) |
| `make up` / `make down` / `make logs` | Docker Compose stack |
| `make migrate` / `make migrate-deploy` / `make seed` | Migration & seed |
| `make studio` | Prisma Studio |

## Test

```bash
# Tạo DB riêng cho test (tuỳ chọn, nếu không sẽ dùng DATABASE_URL)
docker compose exec -T postgres psql -U postgres -d rest_api -c "CREATE DATABASE rest_api_test;"
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/rest_api_test?schema=public" npx prisma migrate deploy
TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/rest_api_test?schema=public" make test
```

Bộ test (`tests/api.test.ts`) kiểm tra: validation & error format, register/login/refresh rotation/logout, RBAC, không lộ `passwordHash`, ownership của task, và truy vấn SQL thuần (`ILIKE`, `GROUP BY`).

## Docker

`Dockerfile` gồm 4 stage: `deps` → `build` → `prod-deps` → `runner` (chạy bằng user không phải root, có HEALTHCHECK). `docker-entrypoint.sh` chạy `prisma migrate deploy` trước khi khởi động server. `docker-compose.yml` gồm `postgres:16-alpine` (volume `pgdata`, healthcheck `pg_isready`) và `api` (đợi postgres healthy).

> Lưu ý: đổi `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` trong `.env` khi deploy; `.env` đã được thêm vào `.gitignore`.
