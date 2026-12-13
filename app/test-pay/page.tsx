import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Container from "../components/Container";
import { createClient } from "../../utils/supabase/server";
import { loginHref } from "../lib/authRedirect";
import { mockPaymentsAllowed } from "../lib/payments/environment";
import { listMockOrders, mockPaymentPath } from "../lib/payments/mock";
import { plannerDestinationName } from "../lib/planner/plannerDestinations";

/** TEST tools (mock provider): the signed-in tester's own orders, each with its test payment page (pay again, refund, chargeback). 404 wherever the mock provider is not allowed. */
export const metadata: Metadata = { title: "طلباتي التجريبية | Travel Smarter", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const STATUS_AR: Record<string, string> = { pending: "بانتظار الدفع", paid: "مدفوع", refunded: "مسترجَع", cancelled: "ملغى", failed: "فشل" };

export default async function MockOrdersPage() {
  if (!mockPaymentsAllowed()) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const orders = user ? await listMockOrders(user.id) : [];

  return (
    <main className="theme-brand py-10">
      <Container className="max-w-lg">
        <div className="rounded-2xl border-2 border-dashed border-amber-400 bg-white p-6 shadow-sm sm:p-8">
          <p className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">بيئة اختبار · الدفع وهمي</p>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">طلباتي التجريبية</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            من هنا تفتح صفحة الدفع التجريبية لأي طلب من طلبات حسابك: تكرار الإشعار، الاسترجاع الكامل، التراجع عنه، والاعتراض البنكي.
          </p>
          {!user ? (
            <Link href={loginHref("/test-pay")} className="mt-5 inline-block text-sm font-semibold text-teal-700 hover:underline">
              سجّل دخولك لترى طلباتك
            </Link>
          ) : orders.length === 0 ? (
            <p className="mt-5 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">لا توجد طلبات لهذا الحساب بعد.</p>
          ) : (
            <ul className="mt-5 space-y-2">
              {orders.map((order) => (
                <li key={order.id}>
                  <Link href={mockPaymentPath(order.id)} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm hover:bg-slate-50">
                    <span className="font-semibold text-slate-900">
                      {order.city_id ? plannerDestinationName(order.city_id, "ar") : "طلب"}
                      <span dir="ltr" className="ms-2 text-xs font-normal text-slate-500">
                        {order.id.slice(0, 8)}
                      </span>
                    </span>
                    <span className="text-slate-700">
                      {STATUS_AR[order.status] ?? order.status}
                      {order.duplicate_of ? " · مكررة" : ""}
                      {order.superseded_at ? " · مستبدَل" : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Container>
    </main>
  );
}
