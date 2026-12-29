// Façade công khai của module users: các module khác chỉ dùng qua đây,
// không truy cập trực tiếp user.repository.
export { userRouter } from './user.routes.js';
export { adminUserRouter } from './admin.routes.js';
export { userService, findPrincipalById } from './user.service.js';
export { adminService } from './admin.service.js';
export { organizerService } from './organizer.service.js';
export { customerService } from './customer.service.js';
export { ROLES, hasRole, hasAnyRole, Admin, Organizer, Customer, toUserEntities, type UserEntities } from './domain/index.js';
export { toUserResponse, type UserResponseDTO } from './user.dto.js';
