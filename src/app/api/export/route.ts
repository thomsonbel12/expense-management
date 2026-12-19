import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { DemoForbiddenError } from "@/lib/auth/demo";
import { todayVN } from "@/lib/dates";
import { buildExport, toCsv } from "@/lib/export";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/export?format=json|csv[&from=YYYY-MM-DD&to=YYYY-MM-DD]: the signed-in owner's full backup, or
 * a transactions CSV (optionally only those dated from…to). Demo gets 403.
 */
export async function GET(request: NextRequest) {
  let user;
  try {
    user = await requireUser({ forbidDemo: true });
  } catch (e) {
    if (e instanceof DemoForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e; // redirect to /login
  }
  const format = request.nextUrl.searchParams.get("format") ?? "json";
  if (format !== "json" && format !== "csv") {
    return NextResponse.json({ error: "format phải là json hoặc csv" }, { status: 400 });
  }

  const day = (k: string) => {
    const v = request.nextUrl.searchParams.get(k);
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  };
  const from = day("from") ?? "0000-01-01";
  const to = day("to") ?? "9999-12-31";

  let bundle;
  try {
    bundle = await buildExport(await createServerSupabase(), user.id);
  } catch (e) {
    console.error("export", e);
    return NextResponse.json({ error: "Không xuất được dữ liệu, bạn thử lại nhé" }, { status: 500 });
  }

  const range = format === "csv" && (day("from") || day("to")) ? `${day("from") ?? "dau"}_${day("to") ?? todayVN()}` : todayVN();
  const name = `vi-hieu-y-${range}.${format}`;
  const headers = {
    "Content-Disposition": `attachment; filename="${name}"`,
    "Cache-Control": "no-store",
  };
  if (format === "json") {
    return new NextResponse(JSON.stringify(bundle, null, 2), {
      headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
    });
  }
  const names = Object.fromEntries(bundle.categories.map((c) => [c.id, { name: c.name }]));
  const csv = toCsv(
    bundle.transactions.filter((t) => t.occurred_on >= from && t.occurred_on <= to).map((t) => ({
      id: t.id,
      kind: t.kind,
      categoryId: t.category_id,
      amount: t.amount,
      occurredOn: t.occurred_on,
      note: t.note,
      source: t.source,
    })),
    names,
  );
  return new NextResponse(csv, { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
}
