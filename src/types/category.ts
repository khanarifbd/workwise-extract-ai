export interface Category {
  id: string;
  name: string;
  slug: string;
  contract?: string;
  color: string;
  sortOrder: number;
  createdAt: Date;
}
