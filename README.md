# Event Ticket Booking System — TypeScript + Node.js REST API

REST API đặt vé sự kiện xây theo **Module-based + Layered Architecture** (`routes → controller → service → repository`) với Prisma + SQL thuần, Zod, Custom Error / Error Middleware, DTO & Response Mapper, JWT Access/Refresh + RBAC (`ADMIN` / `ORGANIZER` / `CUSTOMER`), Docker Compose và Makefile.

> Đang triển khai theo đặc tả `week1-2.drawio`: **DB + Auth/Users + nghiệp vụ đầu tiên `Events & Ticket Types`** đã xong; các nghiệp vụ `Orders → Payments → Tickets/Check-in` sẽ nối tiếp trên nền schema này.

## Yêu cầu

- Node.js >= 20, npm
- Docker + Docker Compose (PostgreSQL/API)
- Make (tuỳ chọn)

## Bắt đầu nhanh

```bash
cp .env.example .env
make install          # npm install + prisma generate
make up               # docker compose up -d --build (api + postgres)
make seed             # seed roles + 3 tài khoản + 1 sự kiện mẫu
```

API: `http://localhost:3000` · Healthcheck: `GET /health` · Xem thêm `api-requests.http`.

Tài khoản seed:

| Email | Mật khẩu | Role |
|---|---|---|
| `admin@example.com` | `Admin@12345` | `ADMIN` |
| `organizer@example.com` | `User@12345` | `ORGANIZER` |
| `user@example.com` | `User@12345` | `CUSTOMER` |

Chạy local không dùng Docker cho API (PostgreSQL vẫn qua `make up`):

```bash
make migrate          # tạo & áp dụng migration
make dev              # tsx watch
```

## Tổ chức code

```
src/
├── config/                     # env (Zod), prisma, logger
├── common/
│   ├── errors/AppError.ts      # AppError + các subclass
│   ├── middlewares/            # asyncHandler, validate, authenticate, authorize, error, notFound
│   ├── types/                  # Express augmentation, auth types
│   └── utils/                  # password, token, response, request
├── modules/
│   ├── auth/                   # auth.{dto,service,controller,routes}.ts + refresh-token.repository.ts
│   ├── users/                  # 3 thực thể + façade, tách biệt khỏi events
│   │   ├── domain/             # roles.ts, base.user.ts, admin.ts, organizer.ts, customer.ts
│   │   ├── admin.{service,controller,routes}.ts
│   │   ├── organizer.service.ts / customer.service.ts
│   │   ├── user.{dto,repository,service,controller,routes}.ts
│   │   └── index.ts            # façade: ROLES, policies, services, routers
│   └── events/                 # event.{dto,repository,service,controller,routes}.ts + index.ts
├── routes.ts                   # mount các module router + /health
├── app.ts                      # tạo Express app (dễ test)
└── server.ts                   # bootstrap + graceful shutdown
prisma/
├── schema.prisma               # 14 bảng theo ERD + outbox_events
├── migrations/*_init/          # kèm CHECK constraints & partial unique index
└── seed.ts
```

| Thành phần | Vị trí | Vai trò |
|---|---|---|
| Custom Error | `src/common/errors/AppError.ts` | `AppError` + `BadRequestError`, `ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError` |
| Error Middleware | `src/common/middlewares/error.ts` | Xử lý `AppError`, `ZodError` → 400 kèm `details`, lỗi JWT → 401, Prisma `P2002` → 409 / `P2025` → 404, còn lại → 500 |
| Zod Validation | `src/common/middlewares/validate.ts`, `src/modules/*/*.dto.ts` | Parse `body/query/params` → `req.validated` |
| DTO / Mapper | `src/modules/*/*.dto.ts` | Schema Zod + `toUserResponse`, `toEventResponse`, `toTicketTypeResponse` — không lộ `passwordHash` |
| Auth / AuthZ | `src/common/middlewares/{authenticate,authorize}.middleware.ts` | JWT Bearer + load user & `user_roles` mới nhất từ DB qua façade `modules/users`, RBAC `ADMIN`/`ORGANIZER`/`CUSTOMER` |
| 3 thực thể user | `src/modules/users/domain/` | `Admin`, `Organizer`, `Customer` kế thừa `UserRoleEntity`; mỗi thực thể có service riêng (`admin.service.ts`, `organizer.service.ts`, `customer.service.ts`) |

**Response format**:

```json
{ "success": true, "data": { } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Validation failed", "details": [] } }
```

## Database (PostgreSQL)

14 bảng: `users`, `roles`, `user_roles`, `refresh_tokens`, `events`, `ticket_types`, `inventories`, `discounts`, `orders`, `order_items`, `payments`, `tickets`, `checkin_logs`, `outbox_events`.

Bất biến được đảm bảo ở **cả service và DB** (trong `migration.sql`):

- `inventories.total = available + reserved + sold`, tất cả `>= 0`; reserve bằng `UPDATE ... WHERE available >= qty`.
- `orders` unique `(user_id, endpoint, idempotency_key)` + `request_hash`, hết hạn sau 10 phút.
- `payments.provider_ref` unique, `tickets.qr_token` unique random.
- Partial unique index `checkin_logs(ticket_id) WHERE result = 'SUCCESS'` (mỗi vé check-in thành công 1 lần).
- Tiền lưu dưới dạng **số nguyên đơn vị nhỏ nhất** (int).

**Prisma + SQL thuần**: CRUD dùng Prisma type-safe; `EventRepository.searchApproved()` dùng `prisma.$queryRaw` với `Prisma.sql` (ILIKE + `COUNT(*) OVER()` + phân trang, escape ký tự đặc biệt) để tham số hoá, tránh SQL injection.

## Auth & phân quyền

- `argon2id` hash mật khẩu; đăng ký luôn gán role `CUSTOMER` qua `user_roles`.
- Access token JWT (15m) gửi qua `Authorization: Bearer <token>`; `authenticate` verify chữ ký rồi load user + `user_roles` từ DB qua façade `modules/users` (role mới nhất, chặn `SUSPENDED`).
- Refresh token JWT (7d, có `jti`) lưu **SHA-256 hash** trong `refresh_tokens`; khi refresh **rotate** trong transaction, logout thu hồi token.
- **3 thực thể nằm rõ trong `src/modules/users/domain/`**, tách biệt khỏi `modules/events`:
  - `Admin` (`admin.service.ts`): quản lý/suspend user, cấp/thu hồi role, duyệt sự kiện.
  - `Organizer` (`organizer.service.ts`): tạo sự kiện, sở hữu event & loại vé của mình (`ownsEvent`, `canManageEvent`).
  - `Customer` (`customer.service.ts`): khách đặt vé (`canPurchaseTickets`, dùng ở module `orders` sau này).
- `modules/events` **không import `userRepository`, không hardcode chuỗi role**: chỉ gọi policy của `users` qua `src/modules/users/index.ts` và tự kiểm tra ownership/nghiệp vụ sự kiện.

## Endpoints

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/health` | public | Healthcheck |
| POST | `/api/v1/auth/register` | public | Đăng ký (`CUSTOMER`) |
| POST | `/api/v1/auth/login` | public | Đăng nhập → `accessToken`, `refreshToken` |
| POST | `/api/v1/auth/refresh` | public | Rotate refresh token |
| POST | `/api/v1/auth/logout` | Bearer | Thu hồi refresh token |
| GET | `/api/v1/auth/me` | Bearer | Thông tin tài khoản + `roles` |
| GET | `/api/v1/users` | ADMIN | Danh sách user (`?page=&limit=`) |
| GET | `/api/v1/users/:id` | ADMIN hoặc chính mình | Chi tiết user |
| PATCH | `/api/v1/users/:id` | ADMIN hoặc chính mình | Cập nhật `name`, `email`, `password` |
| DELETE | `/api/v1/users/:id` | ADMIN | Xoá user (không self-delete) |
| PATCH | `/api/v1/admin/users/:id/status` | ADMIN | Kích hoạt / tạm khoá user (đồng thời thu hồi refresh token) |
| PUT | `/api/v1/admin/users/:id/roles` | ADMIN | Cấp/thu hồi role `ADMIN`/`ORGANIZER`/`CUSTOMER` |
| GET | `/api/v1/events` | public | Sự kiện `APPROVED` (`?q=&page=&limit=`, SQL thuần ILIKE) |
| GET | `/api/v1/events/mine` | ORGANIZER | Sự kiện của mình (mọi trạng thái) |
| GET | `/api/v1/events/:id` | public / owner / ADMIN | Chi tiết sự kiện + loại vé + tồn kho |
| POST | `/api/v1/events` | ORGANIZER | Tạo sự kiện (`PENDING` chờ duyệt) |
| PATCH | `/api/v1/events/:id` | owner / ADMIN | Sửa sự kiện khi `PENDING`/`DRAFT` |
| PATCH | `/api/v1/admin/events/:id/review` | ADMIN | Duyệt `PENDING → APPROVED/REJECTED` (conditional update) |
| POST | `/api/v1/events/:id/ticket-types` | owner / ADMIN | Tạo loại vé + `inventories` trong 1 transaction (chỉ khi `APPROVED`) |

### Ví dụ curl

```bash
curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"organizer@example.com","password":"User@12345"}'

ORGANIZER_TOKEN="<accessToken từ login>"
curl -s -X POST http://localhost:3000/api/v1/events \
  -H "Authorization: Bearer $ORGANIZER_TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Tech Conference 2027","location":"TP. Hồ Chí Minh","startAt":"2027-06-01T09:00:00Z","endAt":"2027-06-01T17:00:00Z"}'

curl -s "http://localhost:3000/api/v1/events?q=conference"
```

## Makefile

| Lệnh | Mô tả |
|---|---|
| `make install` | Cài dependencies + generate Prisma Client |
| `make dev` | Dev server hot reload |
| `make build` / `make start` | Build / chạy production |
| `make typecheck` / `make lint` | Kiểm tra kiểu / ESLint |
| `make test` | Integration test (Vitest + Supertest, cần PostgreSQL) |
| `make up` / `make down` / `make logs` | Docker Compose stack |
| `make migrate` / `make migrate-deploy` / `make seed` | Migration & seed |

## Test

```bash
# Tạo DB riêng cho test (tuỳ chọn, nếu không sẽ dùng DATABASE_URL)
docker compose exec -T postgres psql -U postgres -d rest_api -c "CREATE DATABASE rest_api_test;"
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/rest_api_test?schema=public" npx prisma migrate deploy
TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/rest_api_test?schema=public" make test
```

Bộ test (`tests/api.test.ts` + `tests/users-domain.test.ts`, 20 ca) kiểm tra: health/validation/error format, register với `CUSTOMER`, login/refresh rotation/logout, chặn `SUSPENDED`, RBAC, suspend & cấp/thu hồi role qua `/admin/users`, 3 thực thể domain `Admin`/`Organizer`/`Customer`, không lộ `passwordHash`, luồng Organizer tạo → Admin duyệt → public tìm kiếm ILIKE, tạo loại vé + inventory atomic, ownership, và CHECK constraint của DB.

## Docker

`Dockerfile` gồm 4 stage: `deps` → `build` → `prod-deps` → `runner` (user không phải root, có HEALTHCHECK). `docker-entrypoint.sh` chạy `prisma migrate deploy` trước khi khởi động server. `docker-compose.yml` gồm `postgres:16-alpine` (volume `pgdata`, healthcheck `pg_isready`) và `api` (đợi postgres healthy).

> Đổi `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` trong `.env` khi deploy; `.env` nằm trong `.gitignore`.
