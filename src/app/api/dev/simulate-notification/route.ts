import { NextResponse } from "next/server";

import { simulateNotification } from "@/features/sandbox/server/sandbox-service";
import { AppError } from "@/utils/errors";
import { guardAdminSandbox } from "../sandbox-guard";

export const dynamic = "force-dynamic";

export async function POST() {
  const denied = await guardAdminSandbox();
  if (denied) return denied;

  try {
    return NextResponse.json({ result: await simulateNotification() });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { code: error.code, message: error.message },
        { status: error.status },
      );
    }
    return NextResponse.json({ message: (error as Error).message }, { status: 500 });
  }
}
