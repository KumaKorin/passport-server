import { z } from 'zod'

/**
 * 邮箱输入的统一 Schema。
 *
 * 必须先 trim + 小写再校验格式：Zod 4 中 `z.email().trim()` 会先执行格式校验，
 * 带首尾空白的输入会直接判定为非法邮箱，trim 实际不会生效。
 */
export const emailInputSchema = z.string().trim().toLowerCase().pipe(z.email().max(64))
