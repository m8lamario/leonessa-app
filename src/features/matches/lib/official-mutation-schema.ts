import { z } from "zod";

import { GOAL_MINUTE_MAX, GOAL_MINUTE_MIN } from "./goal-minute";
import { MINUTE_REQUIRED_KINDS } from "./official-mutation-rules";
import { OFFICIAL_MUTATION_KINDS } from "./official-mutation-kinds";

export const officialMutationBodySchema = z
  .object({
    clientMutationId: z.string().uuid(),
    expectedVersion: z.number().int().min(0),
    kind: z.enum(OFFICIAL_MUTATION_KINDS),
    teamSide: z.enum(["HOME", "AWAY"]).optional(),
    playerId: z.string().min(1).nullable().optional(),
    assistPlayerId: z.string().min(1).nullable().optional(),
    minute: z.number().int().min(GOAL_MINUTE_MIN).max(GOAL_MINUTE_MAX).optional(),
    eventId: z.string().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    if (MINUTE_REQUIRED_KINDS.has(value.kind) && value.minute === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minute"],
        message: "Il minuto è obbligatorio.",
      });
    }
  });

export type OfficialMutationBody = z.infer<typeof officialMutationBodySchema>;
