import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Container from "../../components/Container";
import { mockPaymentsAllowed } from "../../lib/payments/environment";
import { loadMockOrder, openClaimToken, verifyMockOrderSignature } from "../../lib/payments/mock";
import { plannerDestinationName } from "../../lib/planner/plannerDestinations";
import { mockPaymentAction } from "../actions";

/**
 * TEST payment page (mock provider). Exists only where app/lib/payments/environment.ts allows the mock provider: on Vercel Production,
 * or with the production database, this route answers 404. Arabic only: it is a tool for the owner's testing, not a customer page.
 */
export const metadata: Metadata = { title: "صفحة دفع تجريبية | Travel Smarter", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RESULTS: Record<string, { tone: "good" | "bad" | "note"; text: string }> = {
  paid: { tone: "good", text: "وصل إشعار الدفع: الطلب مدفوع والمدينة فُتحت (للضيف: بعد ربط الشراء بالحساب)." },
  late_paid: { tone: "good", text: "دُفع على رابط قديم: الدفعة احتُسبت. إن كانت المدينة مدفوعة من قبل فهذا الطلب عُلّم «مكرر» للاسترجاع." },
  duplicate: { tone: "note", text: "إشعار مكرر لنفس الدفعة: لم يتغيّر شيء." },
  awaiting_notification: { tone: "note", text: "الدفع «نجح» عند المزوّد، لكن الإشعار لم يُرسل للموقع بعد. ارجع للموقع لترى حالة الانتظار، ثم أرسل الإشعار من هنا." },
  amount_mismatch: { tone: "bad", text: "رُفض الإشعار: المبلغ لا يطابق الطلب. لم يُفتح شيء." },
  currency_mismatch: { tone: "bad", text: "رُفض الإشعار: العملة لا تطابق الطلب." },
  link_closed: { tone: "bad", text: "هذا الرابط لم يعد صالحًا للدفع (استُبدل أو انتهت مدته)." },
  refunded: { tone: "good", text: "سُجّل استرجاع كامل: أُلغيت الصلاحية الناتجة عن هذا الطلب فقط." },
  not_paid: { tone: "note", text: "الطلب ليس مدفوعًا، فلا يوجد ما يُسترجع." },
  restored: { tone: "good", text: "أُعيدت الصلاحية." },
  no_change: { tone: "note", text: "لم يتغيّر شيء." },
  partial_no_change: { tone: "note", text: "استرجاع جزئي: لا يغيّر الصلاحية." },
  order_not_found: { tone: "bad", text: "الطلب غير موجود." },
  update_failed: { tone: "bad", text: "تعذّر تنفيذ العملية." },
  failed: { tone: "bad", text: "تعذّر تنفيذ العملية." },
};

const STATUS_AR: Record<string, string> = { pending: "بانتظار الدفع", paid: "مدفوع", refunded: "مسترجَع", cancelled: "ملغى", failed: "فشل" };

export default async function MockPaymentPage(props: { params: Promise<{ orderId: string }>; searchParams: Promise<{ k?: string; c?: string; r?: string }> }) {
  if (!mockPaymentsAllowed()) notFound();
  const { orderId } = await props.params;
  const { k, c, r } = await props.searchParams;
  if (!UUID.test(orderId) || !verifyMockOrderSignature(orderId, k)) notFound();
  const loaded = await loadMockOrder(orderId);
  if (!loaded) notFound();
  const { order, sessionExpired } = loaded;

  const current = order.status === "pending" && !sessionExpired;
  const closedLink = (order.status === "pending" && sessionExpired) || order.status === "cancelled";
  const awaiting = r === "awaiting_notification" && order.status === "pending";
  const claimToken = openClaimToken(c);
  const siteReturn = claimToken ? `/claim-purchase?token=${encodeURIComponent(claimToken)}` : `/checkout/success?order_id=${encodeURIComponent(orderId)}`;
  const result = r ? RESULTS[r] : undefined;
  const city = order.city_id ? plannerDestinationName(order.city_id, "ar") : null;

  const button = (action: string, label: string, style: "primary" | "plain" | "danger" = "plain") => (
    <form action={mockPaymentAction}>
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="k" value={k ?? ""} />
      <input type="hidden" name="c" value={c ?? ""} />
      <input type="hidden" name="action" value={action} />
      <button
        type="submit"
        className={
          "w-full rounded-full px-5 py-3 text-sm font-semibold transition-colors " +
          (style === "primary"
            ? "bg-teal-700 text-white shadow-sm hover:bg-teal-800"
            : style === "danger"
              ? "border border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
              : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50")
        }
      >
        {label}
      </button>
    </form>
  );

  return (
    <main className="theme-brand py-10">
      <Container className="max-w-lg">
        <div className="rounded-2xl border-2 border-dashed border-amber-400 bg-white p-6 shadow-sm sm:p-8">
          <p className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">صفحة دفع تجريبية · لا يوجد خصم حقيقي</p>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">{city ? `${city}: خطة مخصصة + دليل المدينة` : "طلب"}</h1>
          <dl className="mt-4 space-y-1.5 text-sm text-slate-700">
            <div className="flex justify-between gap-4">
              <dt>المبلغ</dt>
              <dd dir="ltr" className="font-bold text-slate-900">
                {Number(order.total_ils)} {order.currency || "ILS"}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>حالة الطلب</dt>
              <dd className="font-bold text-slate-900">
                {STATUS_AR[order.status] ?? order.status}
                {order.duplicate_of ? " · دفعة مكررة" : ""}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>المشتري</dt>
              <dd>{order.user_id ? "حساب مسجّل" : "ضيف (لم يُربط بحساب بعد)"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>رقم الطلب</dt>
              <dd dir="ltr" className="text-xs text-slate-500">
                {order.id.slice(0, 8)}
              </dd>
            </div>
          </dl>

          {result && (
            <p
              role="status"
              className={
                "mt-5 rounded-xl px-4 py-3 text-sm font-semibold leading-6 " +
                (result.tone === "good" ? "bg-teal-50 text-teal-900" : result.tone === "bad" ? "bg-rose-50 text-rose-800" : "bg-slate-100 text-slate-800")
              }
            >
              {result.text}
            </p>
          )}

          <div className="mt-6 flex flex-col gap-2.5">
            {current && !awaiting && (
              <>
                {button("pay", "ادفع: الدفع ينجح", "primary")}
                {button("fail", "الدفع يفشل (رجوع بدون خصم)")}
                {button("pay_late", "ادفع: ينجح، لكن الإشعار يتأخر")}
                {button("wrong_amount", "أرسل إشعارًا بمبلغ خاطئ")}
              </>
            )}
            {awaiting && (
              <>
                <a
                  href={siteReturn}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full rounded-full border border-slate-300 bg-white px-5 py-3 text-center text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  افتح الموقع كما يعود إليه الزبون (تبويب جديد)
                </a>
                {button("notify", "أرسل إشعار الدفع الآن", "primary")}
              </>
            )}
            {closedLink && (
              <>
                <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm leading-6 text-slate-700">
                  هذا الرابط مغلق: {order.superseded_at ? "استُبدل بطلب جديد (الزبون غيّر إجاباته أو بدأ من جديد)." : sessionExpired ? "انتهت مدته." : "الطلب ملغى."} مزوّد دفع يحترم
                  الإغلاق يرفض الدفع هنا.
                </p>
                {button("pay_old_link", "ادفع عليه على أي حال (مزوّد لا يغلق الروابط القديمة)", "danger")}
              </>
            )}
            {order.status === "paid" && (
              <>
                <Link href={siteReturn} className="w-full rounded-full bg-teal-700 px-5 py-3 text-center text-sm font-semibold text-white shadow-sm hover:bg-teal-800">
                  ارجع للموقع
                </Link>
                {button("notify", "كرّر إشعار الدفع (نفس الدفعة)")}
                {button("refund", "استرجاع كامل", "danger")}
                {button("chargeback", "اعتراض بنكي كامل (chargeback)", "danger")}
              </>
            )}
            {order.status === "refunded" && (
              <>
                {button("undo_refund", "تراجع عن الاسترجاع")}
                {button("chargeback_revert", "إلغاء الاعتراض البنكي")}
                {button("notify", "أرسل إشعار دفع قديمًا (يجب ألا يعيد الصلاحية)")}
              </>
            )}
          </div>

          <p className="mt-6 text-xs leading-5 text-slate-500">
            كل زر هنا يمر بنفس كود الموقع وقاعدة البيانات التي يستعملها مزوّد الدفع الحقيقي. هذه الصفحة غير موجودة على الموقع الحقيقي.{" "}
            <Link href="/test-pay" className="font-semibold text-teal-700 hover:underline">
              طلباتي التجريبية
            </Link>
          </p>
        </div>
      </Container>
    </main>
  );
}
