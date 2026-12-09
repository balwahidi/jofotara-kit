<div dir="rtl">

# jofotara-kit

<div dir="ltr">

[![npm version](https://img.shields.io/npm/v/jofotara-kit)](https://www.npmjs.com/package/jofotara-kit)
[![npm downloads](https://img.shields.io/npm/dm/jofotara-kit)](https://www.npmjs.com/package/jofotara-kit)

</div>

**العربية** · [English](README.md) · [جرّبها في متصفحك](https://balwahidi.github.io/jofotara-kit/?lang=ar)

**جرّب ربطك مع نظام الفوترة الوطني على جهازك، قبل أن ترسل فاتورة حقيقية واحدة.**

نظام الفوترة الوطني (JoFotara) هو نظام الفوترة الإلكترونية في الأردن، وتديره دائرة ضريبة الدخل والمبيعات. لا يوفّر النظام أي بيئة تجريبية: كل طلب ترسله ببيانات اعتماد حقيقية يُنشئ سجلاً ضريبياً حقيقياً. لذلك يُكتشف الخطأ في ملف XML عادةً حين يرفضه النظام الحقيقي، أو ما هو أسوأ: حين يقبل فاتورة فيها خطأ.

`jofotara-kit` هي بيئة التجربة الناقصة. تفحص مستنداتك وفق قواعد الدليل الفني الصادر عن الدائرة، وتشغّل نسخة محلية من واجهة نظام الفوترة لاختباراتك، وتنشئ لك فواتير وإرجاعات صحيحة، وترسلها بأمان حين تبدأ التشغيل الفعلي.

> هذه الأداة غير تابعة لدائرة ضريبة الدخل والمبيعات. اجتياز فحص `jofotara-kit` يعني أن المستند "يطابق كل القواعد التي نعرفها"، لا أن الدائرة قبلته.

## المحتويات

- [ما الذي تحصل عليه](#ما-الذي-تحصل-عليه)
- [ابدأ من هنا](#ابدأ-من-هنا)
- [فحص مستند](#فحص-مستند)
- [التجربة على نسخة محلية من النظام](#التجربة-على-نسخة-محلية-من-النظام)
- [إنشاء الفواتير والإرجاعات](#إنشاء-الفواتير-والإرجاعات)
- [مطابقة الإرجاع مع فاتورته الأصلية](#مطابقة-الإرجاع-مع-فاتورته-الأصلية)
- [الإرسال إلى نظام الفوترة بأمان](#الإرسال-إلى-نظام-الفوترة-بأمان)
- [التشغيل بدون Node.js عبر Docker](#التشغيل-بدون-nodejs-عبر-docker)
- [مع وكلاء الذكاء الاصطناعي](#مع-وكلاء-الذكاء-الاصطناعي)
- [قواعد لا تتهاون فيها](#قواعد-لا-تتهاون-فيها)
- [مرجع سريع](#مرجع-سريع)
- [المساهمة](#المساهمة)

## ما الذي تحصل عليه

| الأداة | ماذا تفعل | طريقة الاستخدام |
|---|---|---|
| **الفاحص** | يقرأ فاتورتك ويذكر كل قاعدة تخالفها، مع رقم الصفحة في دليل الدائرة وطريقة الإصلاح | `validate`، أو [صفحة الفحص في المتصفح](https://balwahidi.github.io/jofotara-kit/?lang=ar) |
| **نسخة محلية من النظام** | نسخة من واجهة نظام الفوترة على جهازك. تتذكّر ما قبلته، فترفض التكرار وإرجاع كمية أكبر مما بيع كما ينبغي | `serve` |
| **المنشئ** | يحوّل بيانات البيع إلى فاتورة أو إرجاع صحيح: ضريبة المبيعات، والخصومات، والبنود المعفاة والخاضعة لنسبة صفر، والإرجاع الجزئي الذي يطابق مجموعه الفاتورة تماماً | `build`، أو <code dir="ltr">buildInvoice()</code> في الشيفرة |
| **الإرسال الآمن** | يرسل المستندات ويميّز بين المقبول والمرفوض و"غير المعروف"، فلا تتحول مهلة انتظار منتهية إلى سجل ضريبي مكرر | `send`، أو <code dir="ltr">createClient()</code> في الشيفرة |
| **النماذج** | فواتير وإرجاعات جاهزة بالشكل الوارد في الدليل تماماً | `template` |
| **أدوات وكلاء الذكاء الاصطناعي** | خادم MCP ومهارة تعلّمان Claude Code وCursor وDevin وغيرها كيف يعمل نظام الفوترة | `mcp`، والمهارة في [`skills/jofotara`](skills/jofotara) |

تغطي الأداة فواتير ضريبة الدخل (011 و021)، والمبيعات العامة (012 و022)، والمبيعات الخاصة (013 و023): الفواتير، والإرجاع الكامل والجزئي والمتعدد.

## ابدأ من هنا

**تريد فحص فاتورة واحدة فقط؟** الصقها في [صفحة الفحص](https://balwahidi.github.io/jofotara-kit/?lang=ar). لا حاجة إلى تثبيت أي شيء، ولا يخرج شيء مما تلصقه من متصفحك.

**تبني الربط بـ Node.js أو TypeScript؟** ثبّت الحزمة (تحتاج Node.js بالإصدار 22.18 أو أحدث):

</div>

```bash
npm install jofotara-kit
```

<div dir="rtl">

**تعمل بـ PHP أو .NET أو Python أو Java؟** كل الميزات متاحة من سطر الأوامر، عبر `npx` (يحتاج Node.js) أو [Docker](#التشغيل-بدون-nodejs-عبر-docker) (لا يحتاج شيئاً آخر).

### جولة في خمس دقائق

1. احصل على نموذج فاتورة مبيعات بالشكل الذي يتوقعه الدليل.
2. افحصه (عدّل فيه أولاً إن أردت أن ترى كيف يُكتشف الخطأ).
3. شغّل نسخة محلية من نظام الفوترة على المنفذ 8080.
4. من طرفية أخرى، أرسل النموذج إليها.

</div>

```bash
# 1
npx jofotara-kit template invoice > invoice.xml

# 2
npx jofotara-kit validate invoice.xml

# 3
npx jofotara-kit serve --port 8080

# 4
curl -s http://127.0.0.1:8080/core/invoices/ \
  -H "Client-Id: test" -H "Secret-Key: test" -H "Content-Type: application/json" \
  -d "$(npx jofotara-kit template invoice --body)"
```

<div dir="rtl">

ثم اجعل عنوان الخادم في نظامك `http://127.0.0.1:8080` بدلاً من `https://backend.jofotara.gov.jo`، ولا يتغيّر شيء آخر.

## فحص مستند

يقرأ `validate` ملف XML، أو جسم الطلب بصيغة JSON (<code dir="ltr">{&quot;invoice&quot;: &quot;&lt;base64&gt;&quot;}</code>)، أو base64 مباشرة:

</div>

```bash
npx jofotara-kit validate invoice.xml
npx jofotara-kit validate out/*.xml            # عدة ملفات
cat invoice.xml | npx jofotara-kit validate    # من المدخل القياسي
```

<div dir="rtl">

تذكر كل ملاحظة القاعدة، وموضعها في ملف XML، والصفحة التي جاءت منها في الدليل، وطريقة الإصلاح. في هذا المثال وُضع الرمز `E` لبند معفى، وهو خطأ شائع (الصحيح `Z`):

</div>

```text
FAIL  invoice.xml  (invoice 388/012, 1 errors, 0 warnings)
  error   JOF-LIN-007 InvoiceLine 2: category "E" (use Z for exempt). [manual p.41, 53, 78]
          at /Invoice/cac:InvoiceLine[2]/cac:TaxTotal/cac:TaxSubtotal/cac:TaxCategory/cbc:ID
          fix: Only S, Z and O exist. Note: Z means EXEMPT and O means ZERO-RATED (not E).
```

<div dir="rtl">

ينتهي الأمر برمز الخروج 1 إن كان في أي مستند خطأ، فيناسب أنظمة التكامل المستمر (CI) مباشرة. اجعل اختباراتك تحفظ ملفات XML التي ينتجها نظامك، ثم افحصها كلها:

</div>

```bash
npx jofotara-kit validate out/*.xml
```

<div dir="rtl">

ومن الشيفرة:

</div>

```ts
import { validate } from 'jofotara-kit';

const report = validate(xml);
if (!report.ok) throw new Error(report.findings.map((f) => `${f.rule}: ${f.message}`).join('\n'));
```

<div dir="rtl">

يعرض الأمر `npx jofotara-kit rules` كل القواعد، وتذكر كل قاعدة مصدرها:

| المصدر | المعنى |
|---|---|
| `manual p.N` | منصوص عليها في الدليل الفني لواجهة الفوترة الوطنية، الإصدار 1.4 (2023-12-01)، الصفحة N |
| `verified` | مؤكَّدة على النظام الحقيقي، من رد حقيقي شاركه أحد المستخدمين |
| `inferred` | مستنتجة من معيار UBL 2.1 أو من أصول المحاسبة، ولا ينص عليها الدليل |

## التجربة على نسخة محلية من النظام

</div>

```bash
npx jofotara-kit serve --port 8080
```

<div dir="rtl">

يجيب خادم المحاكاة على <code dir="ltr">POST /core/invoices/</code> كما يجيب النظام الحقيقي: بالترويستين `Client-Id` و`Secret-Key`، وبجسم الطلب <code dir="ltr">{&quot;invoice&quot;: base64}</code>، وبردود على شكل ردود نظام الفوترة (`EINV_STATUS` و`EINV_RESULTS` و`EINV_QR`). يطبّق كل الفحوص، ويتذكّر ما قبله، فيرفض أيضاً:

- المستند نفسه إذا أُرسل مرتين، أو مستنداً جديداً يكرر رقم فاتورة سابقة؛
- الإرجاع على فاتورة لم يقبلها؛
- إرجاع كمية أكبر مما بيع، حتى لو توزّعت على عدة إرجاعات جزئية.

تجربة جيدة: أرسل فاتورة، ثم إرجاعاً جزئياً، ثم إرجاعاً ثانياً، ثم إرجاعاً يتجاوز ما بيع. يجب أن يُرفض الأخير.

رموز QR التي يصدرها خادم المحاكاة تبدأ عند فك ترميزها بـ <code dir="ltr">JOFOTARA-KIT MOCK|NOT A TAX DOCUMENT|…</code>، فلا يمكن الخلط بينها وبين الرموز الحقيقية.

<details>
<summary>خيارات وإضافات</summary>

- <code dir="ltr">--client-id ID --secret-key KEY</code>: لا يقبل إلا بيانات الاعتماد هذه. ويقبل أي بيانات افتراضياً.
- <code dir="ltr">--reject-status 200</code>: يرسل الرفض مع HTTP 200، لتختبر أن نظامك لا يعدّ كل رد 200 نجاحاً.
- <code dir="ltr">--host</code>: للاستماع على عنوان آخر. الافتراضي `127.0.0.1`.
- يضيف كل رد المفتاح `JOFOTARA_KIT`، وفيه كل الملاحظات وطريقة إصلاحها.
- `GET /_kit/invoices` يعرض ما قبله الخادم، و`DELETE /_kit/invoices` يمسحه. لا يطلب هذان المساران بيانات اعتماد، فأبقِ الخادم على `127.0.0.1` أو على شبكة خاصة بك.

</details>

## إنشاء الفواتير والإرجاعات

صِف عملية البيع، ويتولّى المنشئ حسابات الفوترة ويكتب ملف XML يجتاز كل القواعد.

</div>

```ts
import { buildInvoice, buildCreditNote } from 'jofotara-kit';

const invoice = buildInvoice({
  id: 'INV-1001', icv: 57,                       // رقم فاتورتك وعداد الفواتير
  seller: { taxNumber: '…', name: '…', incomeSourceSequence: '…' },
  pricesIncludeTax: true,                        // أسعار شاملة للضريبة، ويستخرج المنشئ الضريبة بدقة
  lines: [
    { name: 'قهوة', quantity: 3, unitPrice: 2.5, taxRate: 16, discount: { percent: 10 } },
    { name: 'خبز', quantity: 2, unitPrice: 0.75, taxRate: 0, taxCategory: 'Z' },
  ],
  orderDiscount: { amount: 1 },                  // يوزّعه المنشئ على البنود
});
// invoice.xml, invoice.body, invoice.document

const ret = buildCreditNote({
  original: storedInvoiceXml,                    // ملف XML الذي أرسلته واحتفظت به
  previousReturns: [storedReturnXml],            // الإرجاعات السابقة عليها
  lines: [{ lineId: 1, quantity: 1 }],           // أو 'all' لإرجاع كل ما تبقّى
  reason: 'إرجاع من الزبون', id: 'RET-1001', icv: 58,
});
```

<div dir="rtl">

- `seller`: الرقم الضريبي، والاسم كما هو مسجّل لدى الدائرة، و**تسلسل مصدر الدخل** من بوابة الفوترة.
- `icv`: عداد تحتفظ به أنت (1، 2، 3…).
- `invoice.xml` ملف XML، و`invoice.body` جسم الطلب الجاهز للإرسال، و`invoice.document` كل المبالغ المحسوبة.

ما يتولّاه المنشئ عنك:

- **الحساب:** حساب دقيق حتى جزء من المليون من الدينار. ومع `pricesIncludeTax` يساوي كل سطر مع ضريبته ما دفعه الزبون تماماً.
- **الضريبة:** `S` بإحدى النسب المعتمدة. أما البند بنسبة 0٪ فيجب أن يحدد `Z` (معفى) أو `O` (خاضع لنسبة صفر)، وتُرفض أي نسبة أخرى قبل كتابة XML.
- **الخصومات:** لا يقبل النظام الخصم إلا على مستوى السطر، فيوزّع المنشئ خصم الطلب على البنود.
- **المشتري:** زبون نقدي افتراضياً، ومشترٍ باسمه حيث يشترطه الدليل: فواتير الذمم، والفواتير النقدية التي تتجاوز 10,000 دينار.
- **الإرجاع:** يُبنى من ملف XML الأصلي الذي احتفظت به. تُنسخ منه أرقام السطور والأسماء والأسعار والضريبة والمشتري ونوع الفاتورة، ويحصل إرجاع المبيعات على الحقول الإضافية التي يشترطها، وتُتابَع الكميات المُرجَعة عبر الإرجاعات. آخر إرجاع لكل سطر يأخذ ما تبقّى بالضبط، فيطابق مجموع الإرجاعات الفاتورة حتى آخر فلس.
- **الأخطاء:** خطأ `BuildError` رمزه `code` هو القاعدة التي كانت ستُخالَف، مثل `JOF-STA-005` عند إرجاع كمية أكبر مما بيع.

احتفظ برقم UUID لكل مستند ترسله: إعادة المحاولة بعد انتهاء المهلة يجب أن ترسل ملف XML نفسه. والدالة <code dir="ltr">readDocument(xml)</code> تقرأ أي مستند محفوظ وتعيد مبالغه.

ضريبة المبيعات الخاصة (013 و023) مبنية وفق معادلات الدليل (الصفحات من 56 إلى 80)، لكنها لم تُجرَّب بعدُ على النظام الحقيقي، ويذكر المنشئ ذلك في `warnings`.

### من PHP أو .NET أو Python أو Java

يأخذ الأمر `jofotara-kit build` الحقول نفسها بصيغة JSON، فيمكن استدعاؤه من أي لغة:

</div>

```bash
npx jofotara-kit build invoice.json > INV-1001.xml
npx jofotara-kit build invoice.json --body     # جسم الطلب بدلاً من XML
npx jofotara-kit build invoice.json --json     # {xml, body, document, warnings}
```

<div dir="rtl">

في الإرجاع تُذكر الفاتورة الأصلية والإرجاعات السابقة بمسار الملف، نسبةً إلى ملف JSON:

</div>

```json
{
  "type": "credit-note",
  "original": "INV-1001.xml",
  "previousReturns": ["RET-1000.xml"],
  "lines": [{ "lineId": 1, "quantity": 1 }],
  "reason": "إرجاع من الزبون",
  "id": "RET-1001",
  "icv": 58
}
```

<div dir="rtl">

إن خالفت المدخلات قاعدةً ما، ينتهي الأمر برمز الخروج 1 ويطبع القاعدة والسبب.

## مطابقة الإرجاع مع فاتورته الأصلية

قد يبدو الإرجاع سليماً وحده ويبقى خاطئاً بالنسبة إلى فاتورته: سطر أُعيد ترقيمه، أو سعر مختلف، أو وحدات أكثر مما بيع، أو ردّ المبلغ كاملاً عن وحدات بيعت بخصم. أعطِ `validate` الفاتورة الأصلية والإرجاعات المقبولة عليها سابقاً، فيفحص ذلك كله أيضاً. وهذه هي فحوص السجل نفسها التي يطبّقها خادم المحاكاة (قواعد `JOF-STA`).

</div>

```bash
npx jofotara-kit validate RET-1002.xml --original INV-1001.xml --previous RET-1001.xml
```

<div dir="rtl">

كرّر <code dir="ltr">--previous</code> لكل إرجاع سابق. وللتجربة بالنماذج:

</div>

```bash
npx jofotara-kit template credit-note > return.xml
npx jofotara-kit template credit-note --original > invoice.xml
npx jofotara-kit validate return.xml --original invoice.xml
```

<div dir="rtl">

ومن الشيفرة:

</div>

```ts
const report = validate(returnXml, { original: invoiceXml, previousReturns: [earlierReturnXml] });
report.checkedAgainst;   // { original: { id, uuid }, previousReturns: 1 }
```

<div dir="rtl">

إن تعذّر استخدام هذه المستندات (كأن يكون المستند فاتورة لا إرجاعاً، أو تتعذّر قراءة أحد الملفات، أو يكون الأصل نفسه إرجاعاً، أو يعود إرجاع سابق إلى فاتورة أخرى) يرمي `validate` خطأ `ReturnContextError` له رمز `code`، وينتهي سطر الأوامر برمز الخروج 2 مع اسم الملف. وفي صفحة الفحص الميزة نفسها: الصق إرجاعاً فتطلب منك الفاتورة الأصلية.

## الإرسال إلى نظام الفوترة بأمان

عند التشغيل الفعلي، الخطر ليس في ملف XML بل في الرد. انتهاء مهلة الانتظار لا يعني أن الفاتورة رُفضت، وإرسال مستند جديد لعملية البيع نفسها قد يُنشئ سجلاً ضريبياً مكرراً. يصنّف العميل كل رد إلى واحدة من أربع نتائج:

</div>

```ts
import { createClient, JOFOTARA_PRODUCTION_URL } from 'jofotara-kit';

const jofotara = createClient({
  baseUrl: 'http://127.0.0.1:8080',   // إلزامي: خادم المحاكاة، أو JOFOTARA_PRODUCTION_URL بقرار واعٍ
  clientId: process.env.JOFOTARA_CLIENT_ID!,
  secretKey: process.env.JOFOTARA_SECRET_KEY!,
});

const outcome = await jofotara.submit(invoice);
```

<div dir="rtl">

تحصل على `Client-Id` و`Secret-Key` من شاشة ربط الأجهزة في بوابة الفوترة.

| `outcome.status` | متى | ماذا تفعل |
|---|---|---|
| `accepted` مقبولة | نجاح HTTP **و**حالة نجاح صريحة **و**رمز QR | احفظ `outcome.qr` والرد كاملاً، واطبع رمز QR على الفاتورة. |
| `rejected` مرفوضة | رفض صريح دون أي دليل على القبول، حتى لو جاء مع HTTP 200 | اعرض `outcome.errors`، ثم أصلح المستند وأعد إرساله. |
| `unknown` غير معروفة | انتهاء المهلة، أو انقطاع الاتصال، أو رد غير مقروء، أو خطأ 5xx، أو نجاح دون رمز QR، أو رد متناقض | **لا ترسل مستنداً جديداً لعملية البيع هذه.** تحقّق من البوابة، وإن أعدت المحاولة فأرسل ملف XML نفسه (رقم UUID نفسه). |
| `not-sent` لم تُرسل | فشل المستند في الفحص، أو تعذّر الوصول إلى الخادم أصلاً | لم يُسجَّل شيء. أصلح المستند وأرسله. |

يفحص العميل كل مستند قبل إرساله (يمكن إيقاف ذلك بـ `validateBeforeSending: false`)، ولا يعيد المحاولة من تلقاء نفسه، ولا يضع المفتاح السري في أي نتيجة. وإن كانت لديك شيفرة HTTP خاصة بك، فالدالة <code dir="ltr">classifyResponse(status, body)</code> تطبّق القواعد نفسها على رد حصلت عليه.

من سطر الأوامر، تُرسل المستندات بالترتيب ويتوقف الإرسال عند أول مستند لم يُقبل، فلا يُرسَل إرجاع بعد فشل فاتورته:

</div>

```bash
npx jofotara-kit send INV-1001.xml RET-1001.xml   # إلى خادم المحاكاة افتراضياً
```

<div dir="rtl">

الخيار <code dir="ltr">--production</code> يرسل إلى `https://backend.jofotara.gov.jo`، ويأخذ بيانات الاعتماد من متغيرات البيئة `JOFOTARA_CLIENT_ID` و`JOFOTARA_SECRET_KEY` فقط، لا من سطر الأوامر، حتى لا تُحفظ في سجل الطرفية. رموز الخروج: 0 مقبولة، و1 مرفوضة أو لم تُرسل، و3 غير معروفة.

## التشغيل بدون Node.js عبر Docker

تحتوي الصورة `ghcr.io/balwahidi/jofotara-kit` على أداة سطر الأوامر كاملة، لمعالجات amd64 وarm64. وإن شغّلتها دون أي أمر، يبدأ خادم المحاكاة.

</div>

```bash
docker run --rm -p 127.0.0.1:8080:8080 ghcr.io/balwahidi/jofotara-kit          # خادم المحاكاة على المنفذ 8080
docker run --rm -i ghcr.io/balwahidi/jofotara-kit validate < invoice.xml
docker run --rm -v "$PWD:/work" ghcr.io/balwahidi/jofotara-kit validate out/*.xml
docker run --rm -i ghcr.io/balwahidi/jofotara-kit build < sale.json > invoice.xml
```

<div dir="rtl">

تعمل الصورة داخل المجلد <code dir="ltr">/work</code>، فاربط به المجلد الذي يحتوي ملفاتك. ويجب أن تبقى مسارات `original` و`previousReturns` في ملف الإرجاع داخله.

<details>
<summary>ملاحظات لـ Windows والشبكة</summary>

- لا يدعم PowerShell الرمز <code dir="ltr">&lt;</code> ولا يوسّع <code dir="ltr">*.xml</code>، فاربط المجلد واذكر كل ملف باسمه:

<div dir="ltr">

```powershell
docker run --rm -v "${PWD}:/work" ghcr.io/balwahidi/jofotara-kit validate invoice.xml
```

</div>

- يحوّل Windows PowerShell 5.1 أي مخرجات تُكتب بـ <code dir="ltr">&gt;</code> إلى ترميز UTF-16 فيفسد ملف XML. استخدم PowerShell 7.4 أو أحدث، أو اقرأ مخرجات `build` من شيفرتك مباشرة.
- في Git Bash ضع `MSYS_NO_PATHCONV=1` قبل `docker` حتى لا يُغيَّر المسار <code dir="ltr">/work</code>.
- داخل الحاوية يشير `127.0.0.1` إلى الحاوية نفسها. فلإرسال المستندات بـ `send` إلى خادم المحاكاة على جهازك أضف <code dir="ltr">--base-url http://host.docker.internal:8080</code>، وعلى Linux مرّر أيضاً <code dir="ltr">--add-host=host.docker.internal:host-gateway</code> إلى `docker run`.
- مع <code dir="ltr">--production</code> مرّر بيانات الاعتماد بـ <code dir="ltr">-e JOFOTARA_CLIENT_ID -e JOFOTARA_SECRET_KEY</code>.

</details>

## مع وكلاء الذكاء الاصطناعي

لا يعرف وكلاء البرمجة بالذكاء الاصطناعي قواعد نظام الفوترة (أن `Z` تعني معفى مثلاً) ما لم تعطهم طريقة للتحقق. وهناك طريقتان:

**خادم MCP** يعطي Claude Code وCursor وDevin وWindsurf وغيرها من عملاء MCP المنشئَ والفاحصَ كأدوات:

</div>

```json
{
  "mcpServers": {
    "jofotara": { "command": "npx", "args": ["-y", "jofotara-kit", "mcp"] }
  }
}
```

<div dir="rtl">

أدواته: `build_invoice` و`build_credit_note` و`validate_invoice` و`get_template` و`list_rules` و`explain_rule`.

**المهارة** تعلّم الوكيل كيف يعمل نظام الفوترة، وتجعله يفحص مخرجاته بنفسه:

</div>

```bash
npx skills add balwahidi/jofotara-kit
```

<div dir="rtl">

أو انسخ المجلد [`skills/jofotara`](skills/jofotara) إلى مجلد المهارات لدى وكيلك (<code dir="ltr">.claude/skills/</code> أو <code dir="ltr">.devin/skills/</code> أو <code dir="ltr">.cursor/skills/</code> وغيرها).

## قواعد لا تتهاون فيها

- لا يوجد نظام تجريبي حكومي: **لا ترسل مستندات تجريبية إلى النظام الحقيقي أبداً.** جرّب على خادم المحاكاة.
- لا تضع `Secret-Key` في الشيفرة ولا في السجلات.
- احفظ لكل مستند: ملف XML المُرسَل، ورقم UUID، والرد كاملاً؛ فالإرجاع يحتاج إلى الفاتورة الأصلية.
- النتيجة "غير معروفة" ليست رفضاً: تحقّق قبل أن ترسل أي شيء من جديد.
- اطبع رمز QR الوارد في الرد على الفاتورة.

## مرجع سريع

### الأوامر

| الأمر | ماذا يفعل |
|---|---|
| <code dir="ltr">validate [files...] [--json] [--original FILE [--previous FILE]...]</code> | يفحص XML أو جسم الطلب أو base64، ويقرأ من المدخل القياسي إن لم تُذكر ملفات. ومع <code dir="ltr">--original</code> يطابق الإرجاع أيضاً مع فاتورته الأصلية والإرجاعات السابقة. رمز الخروج 1 عند وجود أخطاء، و2 إن تعذّرت المطابقة. |
| <code dir="ltr">serve [--port] [--host] [--client-id] [--secret-key] [--reject-status]</code> | يشغّل خادم المحاكاة المحلي. |
| <code dir="ltr">build [input.json] [--body &#124; --json]</code> | ينشئ فاتورة أو إرجاعاً من JSON، ويقرأ من المدخل القياسي إن لم يُذكر ملف. رمز الخروج 1 إن خالفت المدخلات قاعدة. |
| <code dir="ltr">send &lt;files...&gt; [--production &#124; --base-url URL] [--json] [--timeout MS] [--no-validate]</code> | يرسل المستندات بالترتيب ويصنّف كل رد. يرسل إلى خادم المحاكاة ما لم تحدد غير ذلك. |
| <code dir="ltr">template &lt;name&gt; [--body] [--original]</code> | يطبع نموذجاً أو جسم طلبه. ومع نموذج إرجاع، يطبع <code dir="ltr">--original</code> الفاتورة التي صدر عنها. |
| <code dir="ltr">rules [--json]</code> | يعرض كل القواعد. |
| `mcp` | يشغّل خادم MCP (عبر stdio). |

### النماذج

| الاسم | النوع | المستند |
|---|---|---|
| `invoice` | `388/012` | فاتورة مبيعات نقدية (فيها بنود `S` و`Z` و`O`) |
| `credit-note` | `381/012` | إرجاع مبيعات جزئي |
| `receivable-invoice` | `388/022` | فاتورة مبيعات ذمم (مشترٍ باسمه) |
| `receivable-credit-note` | `381/022` | إرجاع جزئي لفاتورة مبيعات ذمم |
| `income-invoice` | `388/011` | فاتورة دخل نقدية (بلا ضريبة مبيعات) |
| `income-credit-note` | `381/011` | إرجاع دخل جزئي |
| `income-receivable-invoice` | `388/021` | فاتورة دخل ذمم (مشترٍ باسمه) |
| `income-receivable-credit-note` | `381/021` | إرجاع جزئي لفاتورة دخل ذمم |

يتعامل المنشئ والفاحص وخادم المحاكاة أيضاً مع المبيعات الخاصة (013 و023)، لكن لا توجد لها نماذج بعد.

## المساهمة

أثمن ما يمكنك مشاركته هو **رد حقيقي من نظام الفوترة**، خصوصاً رفضاً لم تتوقعه الأداة. أرسل ملف XML بعد حذف الأرقام الضريبية والأسماء وتسلسل مصدر الدخل، ومعه جسم الرد. بهذا تتحول القواعد المستنتجة (`inferred`) إلى قواعد مؤكَّدة (`verified`). ولا تشارك أبداً `Client-Id` أو `Secret-Key`.

</div>

```bash
npm install
npm test
npm run build
```

<div dir="rtl">

## الترخيص

MIT

</div>
