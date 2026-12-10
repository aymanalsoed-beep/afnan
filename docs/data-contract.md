# صيغة محتوى أفنان

المحتوى ملفات JSON في `content/`، على مخطط قاعدة مثابة (`afnan` في `db/002_afnan.sql`)، فتُنقل إليها لاحقًا كما هي.

## المداخل: `content/entries/<رقم السورة>-<اسمها>.json`

مصفوفة مداخل. كل مسألة مدخل واحد:

```json
{
  "id": "naskh-8-65",
  "kind": "naskh",
  "title": "مصابرة الواحد للعشرة",
  "status": "reviewed",
  "summary": "خلاصة بصياغة أفنان في سطرين.",
  "anchors": [
    { "s": 8, "a": 65, "role": "mansukh" },
    { "s": 8, "a": 66, "role": "nasikh" }
  ],
  "aqwal": [{ "text": "مكية", "by": "ابن مسعود", "rajih": true }],
  "evidence": [{ "book": "bukhari", "loc": "4652", "text": "نص النقل بحروفه", "speaker": "ابن عباس", "verified": true }]
}
```

- `kind`: `sabab` أسباب النزول، `makan` المكي والمدني، `naskh` الناسخ والمنسوخ، `munasaba` المناسبات، `mutashabih` المتشابه اللفظي، `mushkil` المشكل، `hukm` الأحكام، `ijaz` الإعجاز، `fadl` الفضائل، `maqsad` المقاصد، `link` صلة بين آيتين.
- `anchors`: `{ "s": سورة }` للسورة كلها، و`{ "s", "a" }` لآية، و`{ "s", "a", "to" }` لمقطع. و`role`: `main`، `nasikh`، `mansukh`، `from`، `to`، `member` (أحد مواضع المتشابه)، `dalil`.
- كل مدخل له أكثر من موضع يظهر تلقائيًا في «روابط بين الآيات» وخريطة الأغصان.
- `status`: `draft` مسودة، و`reviewed` بعد مراجعته على نص المصدر.
- `evidence[].book` معرّف من `content/books.json`، و`loc` رقم الحديث أو «ج/ص».
- حقول خاصة بكل علم تُكتب في المدخل نفسه، كما في المخطط: `event` و`sigha` لسبب النزول، `naskh_kind` و`term_note` للنسخ، `scope` للمناسبة، `diff_kind` للمتشابه، `mushkil_kind` للمشكل.

## السور: `content/surahs/index.json`

أسماء السورة ومقاصدها، بمفتاح رقمها.

## الفحص

`npm run check` قبل كل دمج، ويشغّله سير النشر.
