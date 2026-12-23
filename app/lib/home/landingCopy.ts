import type { Language } from "../homepageTranslations";

/**
 * Homepage copy (landing redesign, December 2026), per language. Arabic: light Palestinian dialect where the page talks to the visitor,
 * clear standard Arabic for payment, prices and policy. English and Hebrew are written for their own readers, not translated word for word
 * (Hebrew still needs a native speaker's review before it is shown; it is off in production, releaseScope.ts).
 *
 * `{price}` is replaced by the price in the visitor's currency (TextWithPrice); `{city}` by the city's name.
 * The price wording matches what is built today: ONE payment of 39 ₪ opens every city offered now (Barcelona, Prague, Budapest), with the
 * full guide of each city planned. Owner decision 2026-12-23, so payments could go live before the per-city purchase exists. The per-city
 * model (39 ₪ per city, docs/per-city-purchase-2026-12/TECH_REPORT.md) is a separate later phase; when it ships, this wording must change
 * with it. The saved-plans limit (30) is shared by all cities, so it is never worded "per city". No promise about future cities.
 */
export type LandingCopy = {
  cityNames: Record<"barcelona" | "prague" | "budapest", string>;
  /** Hero C (destinations + product): the two lines under the start button, the first one carrying what the price buys. */
  heroC: { headline: string; description: string; citiesLabel: string; includes: string; terms: string };
  cta: { start: string; owner: string; video: string; videoClose: string; videoTitle: string };
  preview: { badge: string; dayLabel: string; lunch: string; guideTitle: string; guideLine: string; modes: Record<string, string>; minutes: string };
  problems: { title: string; note: string; items: string[]; bridge: string };
  how: { title: string; steps: { title: string; text: string }[] };
  example: {
    title: string;
    text: string;
    tabsLabel: string;
    inputs: Record<"barcelona" | "prague" | "budapest", string>;
    note: string;
    lockedTitle: string;
    lockedDay: string;
    lockedHint: string;
    loading: string;
    showDay: string;
    guideTitle: string;
    guideText: Record<"barcelona" | "prague" | "budapest", string>;
    guideMore: string;
    photoCredits: string;
    photoCreditsPage: string;
    start: string;
  };
  pricing: {
    perCity: string;
    once: string;
    planTitle: string;
    planText: string;
    guideTitle: string;
    guideText: string;
    listTitle: string;
    points: string[];
    notIncluded: string;
    start: string;
    ownerTitle: string;
    ownerBody: string;
    myPlans: string;
  };
  about: { title: string; stampNumber: string; stampLabel: string; paragraphs: string[]; contact: string; follow: string };
  faq: { title: string; items: { question: string; answer: string }[]; refundLink: string; more: string };
  footer: { slogan: string; contact: string; refund: string; nav: string; follow: string };
  nav: { how: string; example: string; price: string; about: string; faq: string };
};

const ar: LandingCopy = {
  cityNames: { barcelona: "برشلونة", prague: "براغ", budapest: "بودابست" },
  heroC: {
    headline: "خطّط أقل، واستمتع أكثر",
    description: "احكيلنا وين مسافر وشو بتحب، وبنرتّبلك الأماكن والمطاعم والتنقّلات يوم بيوم.",
    citiesLabel: "وين ناوي تسافر؟",
    includes: "خطة مخصّصة + دليل المدينة الكامل",
    terms: "دفعة واحدة لكل المدن · بدون اشتراك",
  },
  cta: {
    start: "ابدأ خطتك",
    owner: "اعمل خطة جديدة",
    video: "شوف الفيديو · 18 ثانية",
    videoClose: "سكّر الفيديو",
    videoTitle: "خطة حقيقية من الموقع",
  },
  preview: {
    badge: "مثال من خطة حقيقية",
    dayLabel: "اليوم 1",
    lunch: "غدا",
    guideTitle: "ودليل برشلونة الكامل",
    guideLine: "أكثر من 150 مكان بأقسام",
    modes: { walking: "مشي", transit: "مواصلات", taxi: "تاكسي", driving: "سيارة" },
    minutes: "د",
  },
  problems: {
    title: "صارت معك؟",
    note: "مواقف بتصير بكل سفرة",
    items: ["كل صباح نفس السؤال: وين نروح اليوم؟", "وصلنا عالمكان… وطلع مسكّر.", "نصّ اليوم راح بالمواصلات."],
    bridge: "خلّي وقتك للسفرة، والترتيب علينا.",
  },
  how: {
    title: "كيف بتشتغل؟",
    steps: [
      { title: "احكيلنا عن سفرتك", text: "المدينة، الأيام، شو بتحب ووين ساكن. الأسئلة مجانية." },
      { title: "ادفع مرة وحدة", text: "دفعة وحدة بتفتحلك خطط المدن المتاحة اليوم، مع الدليل الكامل لكل مدينة." },
      { title: "افتح خطتك", text: "افتح حساب بنفس الإيميل اللي دفعت فيه وأكّده، وخطتك ودليلك بيجهزوا." },
    ],
  },
  example: {
    title: "شوف كيف بتكون خطتك",
    text: "يوم كامل من خطة حقيقية، بدون تسجيل وبدون دفع. اضغط على أي مكان لتشوف تفاصيله.",
    tabsLabel: "اختار المدينة",
    inputs: {
      barcelona: "مثال: 3 أيام · أشهر الأماكن والأكل · بدون تواريخ",
      prague: "مثال: 3 أيام · أشهر الأماكن والتاريخ والأكل · بدون تواريخ",
      budapest: "مثال: 3 أيام · أشهر الأماكن والتاريخ والأكل · بدون تواريخ",
    },
    note: "هاد مثال. خطتك بتنبني من إجاباتك أنت: أيامك واهتماماتك ومكان سكنك.",
    lockedTitle: "باقي أيام المثال",
    lockedDay: "اليوم {n}",
    lockedHint: "بالخطة الكاملة",
    loading: "عم نحمّل المثال…",
    showDay: "شوف اليوم كامل",
    guideTitle: "ومعها دليل {city} الكامل",
    guideText: {
      barcelona: "أكثر من 150 مكان، مرتّبة بأقسام تفتحها وقت ما بدك:",
      prague: "أكثر من 150 مكان، مرتّبة بأقسام تفتحها وقت ما بدك:",
      budapest: "أكثر من 120 مكان، مرتّبة بأقسام تفتحها وقت ما بدك:",
    },
    guideMore: "+{n} أقسام",
    photoCredits: "حقوق صور المثال",
    photoCreditsPage: "كل حقوق الصور",
    start: "ابدأ خطتك",
  },
  pricing: {
    perCity: "{price} لكل المدن",
    once: "دفعة واحدة، بدون اشتراك",
    planTitle: "خطتك المخصصة",
    planText: "برنامج يومي حسب أيامك واهتماماتك ومكان سكنك.",
    guideTitle: "دليل المدينة الكامل",
    guideText: "المعالم، الأكل، وين تسكن، التنقّل والتسوق، بمكان واحد.",
    listTitle: "شو بتحصل؟",
    points: [
      "برنامج يومي بالأماكن والأوقات ومدة كل زيارة",
      "مطاعم على طريقك، وطرق التنقّل بين المحطات",
      "تفاصيل كل مكان وساعات عمله وروابط الخرائط",
      "تعديل خطتك وإعادة بنائها، وخطط جديدة بدون دفع إضافي: حتى 30 خطة محفوظة",
      "تحميل الخطة بصيغة PDF",
      "بدون تاريخ انتهاء",
    ],
    notIncluded: "السعر لخدمة التخطيط فقط، ولا يشمل الطيران أو الإقامة أو تذاكر الأماكن.",
    start: "ابدأ خطتك",
    ownerTitle: "عندك خطة مخصصة ✓",
    ownerBody: "اعمل خطة جديدة أو عدّل خططك بدون دفع إضافي.",
    myPlans: "خططي",
  },
  about: {
    title: "مين إحنا؟",
    stampNumber: "+15",
    stampLabel: "دولة سافرنا إلها",
    paragraphs: [
      "إحنا Travel Smarter. سافرنا لأكثر من 15 دولة، وبنعرف قديش ترتيب السفرة بياخد وقت: وين نروح، وين ناكل، وكيف نتنقّل بين الأماكن.",
      "من هون إجت الفكرة: نرتّبلك سفرتك حسب اهتماماتك، وإنت تستمتع بكل يوم فيها.",
    ],
    contact: "عندك سؤال؟ احكيلنا:",
    follow: "تابعنا:",
  },
  faq: {
    title: "أسئلة قبل ما تبدأ",
    items: [
      {
        question: "شو بتشمل الخطة؟",
        answer:
          "برنامج يومي لكل أيام سفرتك: الأماكن بالترتيب وأوقاتها ومدة كل زيارة، مطاعم على الطريق، التنقّل بين المحطات، تفاصيل كل مكان وساعات عمله، وروابط خرائط Google وApple. ومعها دليل المدينة الكامل.",
      },
      {
        question: "الـ39 شيكل بتشمل كل المدن؟",
        answer: "أكيد. دفعة وحدة بـ39 شيكل بتفتحلك المدن المتاحة اليوم: برشلونة وبراغ وبودابست، مع الدليل الكامل لكل مدينة بتعمل إلها خطة.",
      },
      {
        question: "دليل المدينة مشمول بالسعر؟",
        answer: "أكيد، الـ39 شيكل بتشمل خطتك المخصصة ودليل المدينة الكامل مع بعض.",
      },
      {
        question: "إذا غيّرت موعد سفرتي لنفس المدينة، لازم أدفع مرة ثانية؟",
        answer: "لا، بتقدر تعدّل خطتك وتعمل خطة جديدة لنفس المدينة بدون دفع إضافي. بتقدر تحفظ حتى 30 خطة بحسابك، وإذا وصلت للحد بتحذف خطة قديمة وبتعمل غيرها.",
      },
      {
        question: "كيف بوصل لخطتي بعد الدفع؟",
        answer:
          "الأسئلة والدفع بدون حساب. بعد الدفع افتح حساب أو سجّل دخول بنفس الإيميل اللي دفعت فيه، وأكّد الإيميل من الرسالة اللي بتوصلك، وبعدها اضغط «ابنِ خطتي». الخطة بتضل محفوظة بحسابك وبتفتحها من أي جهاز. إذا ما وصلتك رسالة التأكيد، شوف بمجلد الـSpam، وإذا ما لقيتها راسلنا.",
      },
      {
        question: "لازم أكون حاجز فندق أو عارف التواريخ؟",
        answer: "لا. إذا عندك تواريخ وسكن، بنرتّب الخطة حسبهم. وإذا لسا ما حجزت، بنعملك خطة مرنة بدون تواريخ.",
      },
      {
        question: "الطيران والفنادق والتذاكر مشمولة؟",
        answer: "لا، السعر لخدمة التخطيط فقط. الخطة بتعرضلك معلومات الأسعار لما تكون معروفة، وإذا المكان بدّه حجز مسبق بتشوف هاد.",
      },
      {
        question: "شو سياسة الاسترجاع؟",
        answer:
          "الخطة منتج رقمي، وعمومًا ما بينرجع ثمنه بعد ما يفتحلك. إذا انخصم منك وما وصلك الوصول، أو مشكلة تقنية منعتك تستعمل الخطة، راسلنا مع رقم الطلب: بنحاول نحلّها، وإذا ما قدرنا بنرجّعلك المبلغ.",
      },
    ],
    refundLink: "سياسة الاسترجاع كاملة",
    more: "ما لقيت جوابك؟ راسلنا:",
  },
  footer: { slogan: "خطّط أقل، واستمتع أكثر", contact: "تواصل معنا", refund: "سياسة الاسترجاع", nav: "روابط الموقع", follow: "تابعنا" },
  nav: { how: "كيف بتشتغل", example: "مثال مجاني", price: "السعر", about: "مين إحنا", faq: "أسئلة" },
};

const en: LandingCopy = {
  cityNames: { barcelona: "Barcelona", prague: "Prague", budapest: "Budapest" },
  heroC: {
    headline: "Plan less, enjoy more",
    description: "Tell us where you're going and what you enjoy, and we'll line up the places, the food and getting around, day by day.",
    citiesLabel: "Where are you headed?",
    includes: "Personal plan + the full city guide",
    terms: "One payment for every city · no subscription",
  },
  cta: {
    start: "Start your plan",
    owner: "Create a new plan",
    video: "Watch the video · 18 sec",
    videoClose: "Close the video",
    videoTitle: "A real plan on the site",
  },
  preview: {
    badge: "From a real plan",
    dayLabel: "Day 1",
    lunch: "Lunch",
    guideTitle: "Plus the full Barcelona guide",
    guideLine: "150+ places, in sections",
    modes: { walking: "walk", transit: "transit", taxi: "taxi", driving: "drive" },
    minutes: "min",
  },
  problems: {
    title: "Sound familiar?",
    note: "Things that happen on every trip",
    items: ["Every morning, the same question: where do we go today?", "We got there… and it was closed.", "Half the day went on getting around."],
    bridge: "Keep your time for the trip. We'll do the arranging.",
  },
  how: {
    title: "How it works",
    steps: [
      { title: "Tell us about your trip", text: "The city, your days, what you enjoy and where you're staying. The questions are free." },
      { title: "Pay once", text: "One payment opens plans for every city we offer today, with the full guide for each city." },
      { title: "Open your plan", text: "Create an account with the email you paid with and confirm it. Your plan and guide are ready for you." },
    ],
  },
  example: {
    title: "See what your plan looks like",
    text: "A full day from a real plan. No sign-up, no payment. Tap any place to see its details.",
    tabsLabel: "Choose a city",
    inputs: {
      barcelona: "Example: 3 days · top sights and food · no dates",
      prague: "Example: 3 days · top sights, history and food · no dates",
      budapest: "Example: 3 days · top sights, history and food · no dates",
    },
    note: "This is an example. Your plan is built from your own answers: your days, interests and where you stay.",
    lockedTitle: "The rest of this example",
    lockedDay: "Day {n}",
    lockedHint: "In the full plan",
    loading: "Loading the example…",
    showDay: "See the whole day",
    guideTitle: "Plus the full {city} guide",
    guideText: {
      barcelona: "150+ places in sections you can open any time:",
      prague: "150+ places in sections you can open any time:",
      budapest: "120+ places in sections you can open any time:",
    },
    guideMore: "+{n} more",
    photoCredits: "Example photo credits",
    photoCreditsPage: "All photo credits",
    start: "Start your plan",
  },
  pricing: {
    perCity: "{price} for every city",
    once: "One payment, no subscription",
    planTitle: "Your personal plan",
    planText: "A day-by-day plan around your days, interests and where you're staying.",
    guideTitle: "The full city guide",
    guideText: "Sights, food, where to stay, transport and shopping, in one place.",
    listTitle: "What you get",
    points: [
      "A daily plan with places, times and how long each visit takes",
      "Places to eat along your way, and how to get between stops",
      "Details for every place, opening hours and map links",
      "Edit or rebuild your plan, and make new plans at no extra cost: up to 30 saved plans",
      "Download your plan as a PDF",
      "No expiry date",
    ],
    notIncluded: "The price covers the planning service only. Flights, accommodation and entry tickets are not included.",
    start: "Start your plan",
    ownerTitle: "You have a personal plan ✓",
    ownerBody: "Create a new plan or edit your plans at no extra cost.",
    myPlans: "My plans",
  },
  about: {
    title: "Who we are",
    stampNumber: "15+",
    stampLabel: "countries we've travelled",
    paragraphs: [
      "We're Travel Smarter. We've travelled to more than 15 countries, and we know how long it takes to plan a trip: where to go, where to eat, how to get from place to place.",
      "That's where the idea came from: we plan your trip around what you enjoy, so you can enjoy every day of it.",
    ],
    contact: "Got a question? Write to us:",
    follow: "Follow us:",
  },
  faq: {
    title: "Questions before you start",
    items: [
      {
        question: "What's in the plan?",
        answer:
          "A daily plan for every day of your trip: places in order with their times and visit lengths, places to eat on the way, transport between stops, details and opening hours for every place, and Google and Apple Maps links. It comes with the full city guide.",
      },
      {
        question: "Does the 39 ₪ cover every city?",
        answer: "Yes. One payment of 39 ₪ opens every city we offer today: Barcelona, Prague and Budapest, with the full guide for each city you make a plan for.",
      },
      {
        question: "Is the city guide included in the price?",
        answer: "Yes. The 39 ₪ covers your personal plan and the full city guide together.",
      },
      {
        question: "If my dates change for the same city, do I pay again?",
        answer: "No. You can edit your plan or make a new one for the same city at no extra cost. You can keep up to 30 saved plans in your account; at the limit, delete an old plan to make a new one.",
      },
      {
        question: "How do I get to my plan after paying?",
        answer:
          "You answer the questions and pay without an account. After paying, create an account or sign in with the same email you paid with, confirm the email from the message you receive, then tap “Build my plan”. Your plan stays in your account and opens on any device. If the confirmation email doesn't arrive, check your spam folder, and if it isn't there, write to us.",
      },
      {
        question: "Do I need a hotel booking or fixed dates?",
        answer: "No. If you have dates and a place to stay, we plan around them. If you haven't booked yet, you get a flexible plan without dates.",
      },
      {
        question: "Are flights, hotels or tickets included?",
        answer: "No, the price covers the planning service only. Your plan shows price information where it's known, and tells you when a place needs booking ahead.",
      },
      {
        question: "What's the refund policy?",
        answer:
          "The plan is a digital product, so it's generally not refundable once you have access. If you were charged and didn't get access, or a technical problem stopped you from using it, write to us with your order reference: we'll try to fix it first, and if we can't, we'll refund you.",
      },
    ],
    refundLink: "Full refund policy",
    more: "Didn't find your answer? Write to us:",
  },
  footer: { slogan: "Plan less, enjoy more", contact: "Contact us", refund: "Refund policy", nav: "Site links", follow: "Follow us" },
  nav: { how: "How it works", example: "Free example", price: "Price", about: "Who we are", faq: "Questions" },
};

const he: LandingCopy = {
  cityNames: { barcelona: "ברצלונה", prague: "פראג", budapest: "בודפשט" },
  heroC: {
    headline: "פחות תכנון, יותר הנאה",
    description: "ספרו לנו לאן אתם טסים ומה אתם אוהבים, ואנחנו נסדר לכם את המקומות, האוכל והתחבורה, יום אחרי יום.",
    citiesLabel: "לאן אתם טסים?",
    includes: "תוכנית אישית + מדריך העיר המלא",
    terms: "תשלום אחד לכל הערים · בלי מנוי",
  },
  cta: {
    start: "להתחיל את התוכנית",
    owner: "יצירת תוכנית חדשה",
    video: "לצפייה בסרטון · 18 שניות",
    videoClose: "סגירת הסרטון",
    videoTitle: "תוכנית אמיתית מהאתר",
  },
  preview: {
    badge: "מתוך תוכנית אמיתית",
    dayLabel: "יום 1",
    lunch: "צהריים",
    guideTitle: "ומדריך ברצלונה המלא",
    guideLine: "יותר מ־150 מקומות, לפי נושאים",
    modes: { walking: "הליכה", transit: "תחבורה ציבורית", taxi: "מונית", driving: "רכב" },
    minutes: "דק׳",
  },
  problems: {
    title: "מכירים את זה?",
    note: "דברים שקורים בכל טיול",
    items: ["כל בוקר אותה שאלה: לאן הולכים היום?", "הגענו למקום… והוא היה סגור.", "חצי יום הלך על נסיעות."],
    bridge: "תשאירו את הזמן לטיול, ואת הסידור לנו.",
  },
  how: {
    title: "איך זה עובד?",
    steps: [
      { title: "ספרו לנו על הטיול", text: "העיר, הימים, מה אתם אוהבים ואיפה אתם ישנים. השאלות בחינם." },
      { title: "משלמים פעם אחת", text: "תשלום אחד פותח את התוכניות של כל הערים שאנחנו מציעים כיום, עם המדריך המלא של כל עיר." },
      { title: "פותחים את התוכנית", text: "פותחים חשבון עם המייל שאיתו שילמתם ומאשרים אותו, והתוכנית והמדריך מוכנים." },
    ],
  },
  example: {
    title: "ככה נראית התוכנית שלכם",
    text: "יום שלם מתוך תוכנית אמיתית, בלי הרשמה ובלי תשלום. לחצו על מקום כדי לראות את הפרטים שלו.",
    tabsLabel: "בחירת עיר",
    inputs: {
      barcelona: "דוגמה: 3 ימים · המקומות המפורסמים ואוכל · בלי תאריכים",
      prague: "דוגמה: 3 ימים · המקומות המפורסמים, היסטוריה ואוכל · בלי תאריכים",
      budapest: "דוגמה: 3 ימים · המקומות המפורסמים, היסטוריה ואוכל · בלי תאריכים",
    },
    note: "זו דוגמה. התוכנית שלכם נבנית מהתשובות שלכם: הימים, תחומי העניין ומקום הלינה.",
    lockedTitle: "שאר הימים בדוגמה",
    lockedDay: "יום {n}",
    lockedHint: "בתוכנית המלאה",
    loading: "טוענים את הדוגמה…",
    showDay: "לכל היום",
    guideTitle: "ואיתה המדריך המלא ל{city}",
    guideText: {
      barcelona: "יותר מ־150 מקומות, לפי נושאים שפותחים מתי שרוצים:",
      prague: "יותר מ־150 מקומות, לפי נושאים שפותחים מתי שרוצים:",
      budapest: "יותר מ־120 מקומות, לפי נושאים שפותחים מתי שרוצים:",
    },
    guideMore: "+{n} נוספים",
    photoCredits: "קרדיט לתמונות הדוגמה",
    photoCreditsPage: "כל הקרדיטים לתמונות",
    start: "להתחיל את התוכנית",
  },
  pricing: {
    perCity: "{price} לכל הערים",
    once: "תשלום אחד, בלי מנוי",
    planTitle: "התוכנית האישית שלכם",
    planText: "תוכנית יומית לפי הימים, תחומי העניין ומקום הלינה שלכם.",
    guideTitle: "מדריך העיר המלא",
    guideText: "אטרקציות, אוכל, איפה לישון, תחבורה וקניות, במקום אחד.",
    listTitle: "מה מקבלים?",
    points: [
      "תוכנית יומית עם מקומות, שעות ומשך כל ביקור",
      "מקומות לאכול בדרך, ואיך מגיעים בין התחנות",
      "פרטים על כל מקום, שעות פתיחה וקישורים למפות",
      "עריכה ובנייה מחדש של התוכנית, ותוכניות חדשות בלי תשלום נוסף: עד 30 תוכניות שמורות",
      "הורדת התוכנית כקובץ PDF",
      "בלי תאריך תפוגה",
    ],
    notIncluded: "המחיר הוא לשירות התכנון בלבד, ואינו כולל טיסות, לינה או כרטיסי כניסה.",
    start: "להתחיל את התוכנית",
    ownerTitle: "יש לכם תוכנית אישית ✓",
    ownerBody: "צרו תוכנית חדשה או ערכו את התוכניות שלכם בלי תשלום נוסף.",
    myPlans: "התוכניות שלי",
  },
  about: {
    title: "מי אנחנו?",
    stampNumber: "+15",
    stampLabel: "מדינות שטיילנו בהן",
    paragraphs: [
      "אנחנו Travel Smarter. טיילנו ביותר מ־15 מדינות, ואנחנו יודעים כמה זמן לוקח לתכנן טיול: לאן ללכת, איפה לאכול ואיך לעבור ממקום למקום.",
      "משם הגיע הרעיון: אנחנו מסדרים לכם את הטיול לפי מה שאתם אוהבים, ואתם נהנים מכל יום בו.",
    ],
    contact: "יש לכם שאלה? כתבו לנו:",
    follow: "עקבו אחרינו:",
  },
  faq: {
    title: "שאלות לפני שמתחילים",
    items: [
      {
        question: "מה כוללת התוכנית?",
        answer:
          "תוכנית יומית לכל ימי הטיול: המקומות לפי הסדר עם השעות ומשך כל ביקור, מקומות לאכול בדרך, תחבורה בין התחנות, פרטים ושעות פתיחה לכל מקום, וקישורים ל־Google Maps ול־Apple Maps. ואיתה המדריך המלא לעיר.",
      },
      {
        question: "האם 39 ₪ כוללים את כל הערים?",
        answer: "כן. תשלום אחד של 39 ₪ פותח את כל הערים שאנחנו מציעים כיום: ברצלונה, פראג ובודפשט, עם המדריך המלא של כל עיר שיוצרים לה תוכנית.",
      },
      {
        question: "מדריך העיר כלול במחיר?",
        answer: "כן. 39 ₪ כוללים את התוכנית האישית ואת המדריך המלא לעיר ביחד.",
      },
      {
        question: "אם התאריכים משתנים באותה עיר, צריך לשלם שוב?",
        answer: "לא. אפשר לערוך את התוכנית או ליצור תוכנית חדשה לאותה עיר בלי תשלום נוסף. אפשר לשמור עד 30 תוכניות בחשבון; כשמגיעים למגבלה מוחקים תוכנית ישנה ויוצרים חדשה.",
      },
      {
        question: "איך מגיעים לתוכנית אחרי התשלום?",
        answer:
          "עונים על השאלות ומשלמים בלי חשבון. אחרי התשלום פותחים חשבון או מתחברים עם אותו מייל שאיתו שילמתם, מאשרים את המייל מההודעה שמגיעה, ולוחצים על „בנו את התוכנית שלי”. התוכנית נשמרת בחשבון ונפתחת מכל מכשיר. אם הודעת האישור לא מגיעה, בדקו בתיקיית הספאם, ואם היא לא שם, כתבו לנו.",
      },
      {
        question: "צריך הזמנת מלון או תאריכים קבועים?",
        answer: "לא. אם יש לכם תאריכים ומקום לינה, נבנה את התוכנית לפיהם. אם עוד לא הזמנתם, תקבלו תוכנית גמישה בלי תאריכים.",
      },
      {
        question: "טיסות, מלונות וכרטיסים כלולים?",
        answer: "לא, המחיר הוא לשירות התכנון בלבד. התוכנית מציגה מידע על מחירים כשהוא ידוע, ומציינת כשצריך להזמין מראש.",
      },
      {
        question: "מה מדיניות ההחזרים?",
        answer:
          "התוכנית היא מוצר דיגיטלי, ובדרך כלל אין החזר אחרי שהגישה נפתחה. אם חויבתם ולא קיבלתם גישה, או שתקלה טכנית מנעה מכם להשתמש בה, כתבו לנו עם מספר ההזמנה: ננסה לפתור את זה קודם, ואם לא נצליח, נחזיר לכם את הכסף.",
      },
    ],
    refundLink: "מדיניות ההחזרים המלאה",
    more: "לא מצאתם תשובה? כתבו לנו:",
  },
  footer: { slogan: "פחות תכנון, יותר הנאה", contact: "צרו קשר", refund: "מדיניות החזרים", nav: "קישורים באתר", follow: "עקבו אחרינו" },
  nav: { how: "איך זה עובד", example: "דוגמה בחינם", price: "מחיר", about: "מי אנחנו", faq: "שאלות" },
};

export const LANDING_COPY: Record<Language, LandingCopy> = { ar, en, he };

export const LANDING_CITIES = ["barcelona", "prague", "budapest"] as const;
export type LandingCity = (typeof LANDING_CITIES)[number];

/** The questionnaire, opened on a city (the planner reads `destination` as the first choice only; drafts are untouched). */
export function startPlanHref(city?: LandingCity): string {
  return city ? `/planner?new=1&destination=${city}` : "/planner?new=1";
}
