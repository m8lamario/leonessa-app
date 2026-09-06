import { NextResponse } from "next/server";
import { requireRole } from "@/features/auth/server/guards";
import { deleteFantaRewardRule } from "@/features/rewards/server";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireRole("ADMIN");
    const { id } = await params;
    await deleteFantaRewardRule(admin.id, id);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Errore eliminazione regola";
    return NextResponse.json({ message }, { status: 400 });
  }
}
