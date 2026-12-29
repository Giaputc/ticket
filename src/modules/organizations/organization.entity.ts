/** Thực thể Tổ chức: tên, mã số thuế, gói dịch vụ. */
export class OrganizationEntity {
  constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly taxCode: string | null,
    public readonly plan: string,
  ) {}

  get isPaidPlan(): boolean {
    return this.plan !== 'FREE';
  }
}
