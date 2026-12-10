import type { Prisma } from "@prisma/client";

import {
  SANDBOX_USER_EMAIL_PREFIX,
  SANDBOX_USER_EMAIL_SUFFIX,
} from "@/features/sandbox/server/sandbox-scope";

export const PRODUCTION_FAN_USER_WHERE: Prisma.UserWhereInput = {
  deletedAt: null,
  NOT: {
    AND: [
      { email: { startsWith: SANDBOX_USER_EMAIL_PREFIX } },
      { email: { endsWith: SANDBOX_USER_EMAIL_SUFFIX } },
    ],
  },
};
