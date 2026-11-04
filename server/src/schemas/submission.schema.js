import { z } from "zod";

export const submissionPayloadSchema = z.object({
  platform: z.enum(["leetcode", "codeforces"], {
    errorMap: () => ({ message: "Platform must be either leetcode or codeforces" }),
  }),
  platformSubmissionId: z.string().min(1, "platformSubmissionId is required"),
  problem: z.object({
    id: z.string().min(1, "problem.id is required"),
    slug: z.string().min(1, "problem.slug is required"),
    title: z.string().min(1, "problem.title is required"),
    difficulty: z.string().optional().nullable(),
    url: z.string().url("problem.url must be a valid URL"),
    tags: z.array(z.string()).default([]),
  }),
  language: z.string().min(1, "language is required"),
  code: z.string().min(1, "code cannot be empty"),
  result: z
    .object({
      status: z.string().default("Accepted"),
      runtimeMs: z.number().int().nonnegative().optional().nullable(),
      memoryMb: z.number().nonnegative().optional().nullable(),
      runtimePercentile: z.number().min(0).max(100).optional().nullable(),
      memoryPercentile: z.number().min(0).max(100).optional().nullable(),
    })
    .default({ status: "Accepted" }),
  submittedAt: z.string().datetime({ offset: true }).or(z.string().min(1)),
  client: z
    .object({
      extensionVersion: z.string().optional(),
      userAgent: z.string().optional(),
    })
    .optional(),
});
