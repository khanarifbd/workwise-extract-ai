export interface Category {
  id: string;
  name: string;
  slug: string;
  contract?: string;
  /** Jobs in this category can hold sub-jobs (e.g. one per door). */
  allowsSubJobs?: boolean;
  color: string;
  sortOrder: number;
  createdAt: Date;
}
