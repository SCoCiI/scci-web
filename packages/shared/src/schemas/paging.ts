import { z } from "zod";

/** Back-office lists are paged by page number (?page=2), 20 rows a page. */
export const ADMIN_PAGE_SIZE = 20;

export const pageFields = {
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(ADMIN_PAGE_SIZE),
};

/** What a paged list endpoint returns. */
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
