# Event Ticket Booking System — TypeScript + Node.js REST API

REST API đặt vé sự kiện xây theo **Module-based + Layered Architecture** (`routes → controller → service → repository`) với Prisma + SQL thuần, Zod, Custom Error / Error Middleware, DTO & Response Mapper, JWT Access/Refresh + RBAC 2 tầng (**system `ADMIN`** và **vai trò tổ chức `OWNER`/`ADMIN`/`MEMBER`**), Docker Compose và Makefile.

> Mô hình **B — Organization + Membership + Customer Profile**: `users` là Identity, `organizations` + `org_members` quản lý tổ chức/sự kiện, `customers` là profile mua vé. Đang triển khai theo `week1-2.drawio`: **DB + Auth/Users/Organizations/Customers + nghiệp vụ đầu tiên `Events & Ticket Types`** đã xong; `Orders → Payments → Tickets/Check-in` nối tiếp trên nền schema này.

## Yêu cầu

- Node.js >= 20, npm
- Docker + Docker Compose (PostgreSQL/API)
- Make (tuỳ chọn)

## Bắt đầu nhanh

```bash
cp .env.example .env
make install          # npm install + prisma generate
make up               # docker compose up -d --build (api + postgres)
make seed             # seed system role + tổ chức + thành viên + 1 sự kiện mẫu
```

API: `http://localhost:3000` · Healthcheck: `GET /health` · Xem thêm `api-requests.http`.

Tài khoản seed:

| Email | Mật khẩu | Vai trò |
|---|---|---|
| `admin@example.com` | `Admin@12345` | System role `ADMIN` (duyệt sự kiện, quản trị Identity) |
| `organizer@example.com` | `User@12345` | `OWNER` của `Tech Events Co.` |
| `member@example.com` | `User@12345` | `MEMBER` của `Tech Events Co.` |
| `user@example.com` | `User@12345` | Customer (profile mua vé) |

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
│   ├── middlewares/            # asyncHandler, validate, error, notFound
│   ├── types/                  # Express augmentation, auth types
│   └── utils/                  # password, token, response, request
├── modules/
│   ├── auth/                   # auth.{dto,service,controller,routes}.ts, refresh-token.repository.ts
│   │   └── guards/             # authenticate.guard.ts, is-admin.guard.ts, is-org-member.guard.ts
│   ├── users/                  # Identity: user.entity.ts, user.{dto,repository,service,controller,routes}.ts
│   │   ├── admin.{service,controller,routes}.ts   # quản trị system role & status
│   │   └── index.ts            # façade
│   ├── organizations/          # Organization & Membership
│   │   ├── organization.entity.ts, org-member.entity.ts
│   │   ├── organization.{dto,repository,service,controller,routes}.ts
│   │   └── index.ts            # façade (cung cấp policy canManageEvents cho events)
│   ├── customers/              # Profile khách hàng
│   │   ├── customer.entity.ts
│   │   ├── customer.{dto,repository,service,controller,routes}.ts
│   │   └── index.ts            # façade (assertCanPurchase cho orders)
│   └── events/                 # event.{dto,repository,service,controller,routes}.ts + index.ts
├── routes.ts                   # mount các module router + /health
├── app.ts                      # tạo Express app (dễ test)
└── server.ts                   # bootstrap + graceful shutdown
prisma/
├── schema.prisma               # 17 bảng (ERD + organizations, org_members, customers, outbox_events)
├── migrations/*_init/          # kèm CHECK constraints & partial unique index
└── seed.ts
```

| Thành phần | Vị trí | Vai trò |
|---|---|---|
| Custom Error | `src/common/errors/AppError.ts` | `AppError` + `BadRequestError`, `ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError` |
| Error Middleware | `src/common/middlewares/error.ts` | Xử lý `AppError`, `ZodError` → 400 kèm `details`, lỗi JWT → 401, Prisma `P2002` → 409 / `P2025` → 404, còn lại → 500 |
| Zod Validation | `src/common/middlewares/validate.ts`, `src/modules/*/*.dto.ts` | Parse `body/query/params` → `req.validated` |
| DTO / Mapper | `src/modules/*/*.dto.ts` | Schema Zod + `toUserResponse`, `toOrganizationResponse`, `toCustomerResponse`, `toEventResponse`, `toTicketTypeResponse` — không lộ `passwordHash` |
| Auth / AuthZ | `src/modules/auth/guards/` | `authenticate` (JWT + load Identity/roles/memberships/customerId mới nhất từ DB), `isAdmin`, `isOrgMember(minRole)` |
| Thực thể nghiệp vụ | `users/user.entity.ts`, `organizations/{organization,org-member}.entity.ts`, `customers/customer.entity.ts` | `UserEntity`, `OrganizationEntity`, `OrgMemberEntity` (`OWNER` > `ADMIN` > `MEMBER`), `CustomerEntity` |

**Response format**:

```json
{ "success": true, "data": { } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Validation failed", "details": [] } }
```

## Database (PostgreSQL)

17 bảng: `users`, `roles`, `user_roles`, `refresh_tokens`, `organizations`, `org_members`, `customers`, `events`, `ticket_types`, `inventories`, `discounts`, `orders`, `order_items`, `payments`, `tickets`, `checkin_logs`, `outbox_events`.

- `users`: Identity (`email`, `password_hash`, `status`), không chứa role tổ chức.
- `roles`/`user_roles`: **system role** duy nhất `ADMIN`; đăng ký công khai không gán role.
- `organizations`: tên, mã số thuế, gói dịch vụ (`FREE` / `PRO` / `ENTERPRISE`), **sở hữu `events`**.
- `org_members`: liên kết `User ↔ Organization` kèm `OrgRole` (`OWNER` / `ADMIN` / `MEMBER`), PK `(organization_id, user_id)`.
- `customers`: profile mua hàng gắn 1-1 với `users.user_id` (+ `organization_id` tuỳ chọn); `orders.customer_id` & `tickets.customer_id` trỏ tới đây.

Bất biến được đảm bảo ở **cả service và DB** (trong `migration.sql`):

- `inventories.total = available + reserved + sold`, tất cả `>= 0`; reserve bằng `UPDATE ... WHERE available >= qty`.
- `orders` unique `(customer_id, endpoint, idempotency_key)` + `request_hash`, hết hạn sau 10 phút.
- `payments.provider_ref` unique, `tickets.qr_token` unique random.
- Partial unique index `checkin_logs(ticket_id) WHERE result = 'SUCCESS'` (mỗi vé check-in thành công 1 lần).
- Tiền lưu dưới dạng **số nguyên đơn vị nhỏ nhất** (int).

**Prisma + SQL thuần**: CRUD dùng Prisma type-safe; `EventRepository.searchApproved()` dùng `prisma.$queryRaw` với `Prisma.sql` (ILIKE + `COUNT(*) OVER()` + phân trang, escape ký tự đặc biệt) để tham số hoá, tránh SQL injection.

## Auth & phân quyền

- `argon2id` hash mật khẩu; đăng ký công khai tạo **Identity + profile Customer**, không gán system role hay org membership.
- Access token JWT (15m) gửi qua `Authorization: Bearer <token>`; `authenticate` verify chữ ký rồi load `UserEntity` (system roles + `orgMemberships` + `customerId`) từ DB qua façade `modules/users` (quyền mới nhất, chặn `SUSPENDED`).
- Refresh token JWT (7d, có `jti`) lưu **SHA-256 hash** trong `refresh_tokens`; khi refresh **rotate** trong transaction, logout thu hồi token.
- **2 tầng quyền**:
  - System `ADMIN` (`isAdmin`): quản trị Identity, cấp/thu hồi system role, duyệt sự kiện; có quyền override trên mọi tổ chức.
  - `isOrgMember(minRole)` / `OrganizationService.assertMembership`: lấy `orgId` từ `:orgId` hoặc `body.organizationId`, kiểm tra `OWNER` > `ADMIN` > `MEMBER`; `OWNER` xoá tổ chức, `ADMIN` quản lý thành viên, `MEMBER` tạo/sửa sự kiện & loại vé của tổ chức.
- `modules/events` không import repository của users/organizations trực tiếp: gọi `organizationService.assertCanManageEvents()` / `canManageEvents()` qua façade `modules/organizations`; `modules/customers` cung cấp `assertCanPurchase()` cho `orders` sau này.

## Endpoints

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/health` | public | Healthcheck |
| POST | `/api/v1/auth/register` | public | Đăng ký Identity + Customer profile |
| POST | `/api/v1/auth/login` | public | Đăng nhập → `accessToken`, `refreshToken` |
| POST | `/api/v1/auth/refresh` | public | Rotate refresh token |
| POST | `/api/v1/auth/logout` | Bearer | Thu hồi refresh token |
| GET | `/api/v1/auth/me` | Bearer | Thông tin tài khoản + `roles` + `orgMemberships` + `customerId` |
| GET | `/api/v1/organizations` | public | Danh sách tổ chức (`?page=&limit=`) |
| GET | `/api/v1/organizations/mine` | Bearer | Tổ chức mình là thành viên |
| GET | `/api/v1/organizations/:orgId` | public / member | Chi tiết tổ chức + danh sách thành viên |
| POST | `/api/v1/organizations` | Bearer | Tạo tổ chức (người tạo thành `OWNER`) |
| PATCH | `/api/v1/organizations/:orgId` | org `ADMIN`/`OWNER` | Sửa tên, mã số thuế, gói dịch vụ |
| DELETE | `/api/v1/organizations/:orgId` | org `OWNER` | Xoá tổ chức |
| POST | `/api/v1/organizations/:orgId/members` | org `ADMIN`/`OWNER` | Thêm/cập nhật thành viên (`OWNER` chỉ do `OWNER` cấp) |
| PATCH | `/api/v1/organizations/:orgId/members/:userId` | org `ADMIN`/`OWNER` | Đổi vai trò thành viên (không hạ OWNER cuối) |
| DELETE | `/api/v1/organizations/:orgId/members/:userId` | org `ADMIN`/`OWNER` | Xoá thành viên |
| GET | `/api/v1/customers/me` | Bearer | Profile khách của mình |
| PATCH | `/api/v1/customers/me` | Bearer | Cập nhật `phone` |
| GET | `/api/v1/users` | system `ADMIN` | Danh sách user (`?page=&limit=`) |
| GET | `/api/v1/users/:id` | `ADMIN` hoặc chính mình | Chi tiết user |
| PATCH | `/api/v1/users/:id` | `ADMIN` hoặc chính mình | Cập nhật `name`, `email`, `password` |
| DELETE | `/api/v1/users/:id` | system `ADMIN` | Xoá user (không self-delete) |
| PATCH | `/api/v1/admin/users/:id/status` | system `ADMIN` | Kích hoạt / tạm khoá (thu hồi refresh token) |
| PUT | `/api/v1/admin/users/:id/roles` | system `ADMIN` | Cấp/thu hồi system role `ADMIN` (`[]` để thu hồi) |
| GET | `/api/v1/events` | public | Sự kiện `APPROVED` (`?q=&page=&limit=`, SQL thuần ILIKE) |
| GET | `/api/v1/events/mine` | Bearer | Sự kiện của các tổ chức mình thuộc (mọi trạng thái) |
| GET | `/api/v1/events/:id` | public / thành viên tổ chức | Chi tiết sự kiện + loại vé + tồn kho |
| POST | `/api/v1/events` | thành viên tổ chức (`isOrgMember`) | Tạo sự kiện cho `organizationId` (`PENDING` chờ duyệt) |
| PATCH | `/api/v1/events/:id` | thành viên tổ chức | Sửa sự kiện khi `PENDING`/`DRAFT` |
| PATCH | `/api/v1/admin/events/:id/review` | system `ADMIN` | Duyệt `PENDING → APPROVED/REJECTED` (conditional update) |
| POST | `/api/v1/events/:id/ticket-types` | thành viên tổ chức | Tạo loại vé + `inventories` trong 1 transaction (chỉ khi `APPROVED`) |

### Ví dụ curl

```bash
OWNER_TOKEN=$(curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"organizer@example.com","password":"User@12345"}' | jq -r .data.accessToken)

ORG_ID=$(curl -s http://localhost:3000/api/v1/organizations/mine \
  -H "Authorization: Bearer $OWNER_TOKEN" | jq -r '.data[0].id')

curl -s -X POST http://localhost:3000/api/v1/events \
  -H "Authorization: Bearer $OWNER_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"organizationId\":\"$ORG_ID\",\"title\":\"Tech Conference 2027\",\"location\":\"TP. Hồ Chí Minh\",\"startAt\":\"2027-06-01T09:00:00Z\",\"endAt\":\"2027-06-01T17:00:00Z\"}"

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

Bộ test (`tests/api.test.ts` + `tests/entities.test.ts`, 20 ca) kiểm tra: health/validation/error format, register tạo Identity + Customer profile, login/refresh rotation/logout, chặn `SUSPENDED`, system ADMIN RBAC, suspend & cấp/thu hồi role, quản trị tổ chức & phân cấp `OWNER`/`ADMIN`/`MEMBER` (guard + last OWNER), profile khách, 4 thực thể domain, không lộ `passwordHash`, luồng thành viên tổ chức tạo → system ADMIN duyệt → public tìm kiếm ILIKE, tạo loại vé + inventory atomic, và CHECK constraint của DB.

## Docker

`Dockerfile` gồm 4 stage: `deps` → `build` → `prod-deps` → `runner` (user không phải root, có HEALTHCHECK). `docker-entrypoint.sh` chạy `prisma migrate deploy` trước khi khởi động server. `docker-compose.yml` gồm `postgres:16-alpine` (volume `pgdata`, healthcheck `pg_isready`) và `api` (đợi postgres healthy).

> Đổi `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` trong `.env` khi deploy; `.env` nằm trong `.gitignore`.
