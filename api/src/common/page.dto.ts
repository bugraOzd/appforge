import { z } from 'zod';

const MAX_PAGE = 100_000;
const MAX_PAGE_SIZE = 100;

export const pageQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(MAX_PAGE).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
});
export type PageQuery = z.infer<typeof pageQuerySchema>;

export interface Page<T> {
  items: T[];
  /** The number of items on all pages. */
  total: number;
}

export const pageSchema = <T>(item: z.ZodType<T>) =>
  z.strictObject({
    items: z.array(item),
    total: z.int().meta({ description: 'The number of items on all pages' }),
  });

export const toRange = ({ page, pageSize }: PageQuery) => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});
