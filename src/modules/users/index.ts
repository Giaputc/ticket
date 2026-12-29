// Façade công khai của module Identity; các module khác chỉ dùng qua đây.
export { userRouter } from './user.routes.js';
export { adminUserRouter } from './admin.routes.js';
export { userService, findPrincipalById } from './user.service.js';
export { adminService } from './admin.service.js';
export { UserEntity, toUserEntity } from './user.entity.js';
export { toUserResponse, type UserResponseDTO } from './user.dto.js';
export type { UserWithRelations } from './user.repository.js';
