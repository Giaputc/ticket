/** Thực thể Khách hàng: profile mua hàng gắn 1-1 với User. */
export class CustomerEntity {
  constructor(
    public readonly id: string,
    public readonly userId: string,
    public readonly organizationId: string | null,
    public readonly phone: string | null,
  ) {}

  /** Có profile Customer hợp lệ => được phép đặt vé. */
  canPurchase(): boolean {
    return true;
  }
}
