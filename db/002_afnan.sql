-- =====================================================================
-- أفنان · مخطط علوم القرآن (afnan) · مسودة ١ · ١٠ ديسمبر ٢٠٢٦
-- لم تُطبَّق على أي قاعدة حية. يحتاج: quran (مرقوم) ثم core.
--
-- الفكرة: كل مسألة «مدخل» (entries) من نوع معيّن، تُعلَّق على مقطع أو
-- أكثر من الآيات (anchors)، وفيها أقوال (aqwal) لكل قول قائلوه،
-- وتسندها نقول بحروفها (core.nuqul) وروايات بدرجتها (core.riwayat).
-- ثم لكل علم جدول صغير لما يخصه (asbab، naskh، munasabat...).
-- =====================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS afnan;
SET search_path = afnan, core, public;

-- ---------------------------------------------------------------------
-- 1. المدخل: الوحدة العلمية في أفنان
-- ---------------------------------------------------------------------

CREATE TYPE entry_kind AS ENUM (
  'sabab',        -- سبب نزول
  'makan',        -- المكي والمدني (للسورة أو لآيات مستثناة منها)
  'naskh',        -- ناسخ ومنسوخ
  'munasaba',     -- مناسبة
  'mutashabih',   -- متشابه لفظي (مجموعة مواضع)
  'mushkil',      -- مشكل القرآن وموهم التعارض
  'hukm',         -- آية حكم
  'ijaz',         -- وجه إعجاز
  'fadl',         -- فضيلة سورة أو آية
  'maqsad',       -- مقصد سورة أو مقطع
  'surah_name',   -- اسم سورة وسبب تسميتها
  'link'          -- صلة بين آيتين لا تدخل في نوع مما سبق (تفسير آية بآية، مجمل/مبين...)
);

CREATE TABLE entries (
    id          bigserial PRIMARY KEY,
    kind        entry_kind NOT NULL,
    title       text NOT NULL,
    summary     text,                        -- خلاصة بصياغة أفنان في سطرين
    body        text,                        -- شرح أطول عند الحاجة (Markdown)
    status      core.review_status NOT NULL DEFAULT 'draft',
    created_by  uuid,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX entries_kind ON entries (kind, status);
COMMENT ON TABLE entries IS 'كل مسألة في أفنان مدخل واحد: سبب نزول، نسخ، مناسبة، إشكال... تُعرض في صفحة كل آية تتعلق بها';

-- مواضع المدخل في المصحف. آية، أو مقطع، أو سورة كاملة، أو كلمات بعينها
CREATE TABLE anchors (
    id          bigserial PRIMARY KEY,
    entry_id    bigint NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    role        text NOT NULL DEFAULT 'main' CHECK (role IN (
                  'main',                -- موضع المسألة
                  'nasikh','mansukh',    -- في النسخ
                  'from','to',           -- طرفا الصلة أو المناسبة
                  'member',              -- أحد مواضع المتشابه أو موهم التعارض
                  'dalil')),             -- آية يُستدل بها في المسألة
    surah_no    smallint NOT NULL REFERENCES quran.surahs(no),
    from_ayah   smallint,                    -- فارغ = السورة كلها
    to_ayah     smallint,
    from_word   smallint,                    -- اختياري: بداية الكلمات داخل from_ayah
    to_word     smallint,                    -- اختياري: نهايتها داخل to_ayah
    note        text,                        -- مثل الفرق اللفظي في هذا الموضع من المتشابه
    sort        smallint NOT NULL DEFAULT 0,
    FOREIGN KEY (surah_no, from_ayah) REFERENCES core.ayahs (surah_no, ayah_no),
    FOREIGN KEY (surah_no, to_ayah)   REFERENCES core.ayahs (surah_no, ayah_no),
    CHECK ((from_ayah IS NULL) = (to_ayah IS NULL)),
    CHECK (to_ayah >= from_ayah),
    CHECK (from_word IS NULL OR from_ayah IS NOT NULL)
);
CREATE INDEX anchors_loc ON anchors (surah_no, from_ayah, to_ayah);
CREATE INDEX anchors_entry ON anchors (entry_id);
COMMENT ON TABLE anchors IS 'أين تقع المسألة. للضغط على آية: كل مدخل له anchor يغطيها (أو يغطي سورتها كلها)';

-- الأقوال في المسألة: لكل قول قائلوه وترجيحه
CREATE TABLE aqwal (
    id          bigserial PRIMARY KEY,
    entry_id    bigint NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    text        text NOT NULL,               -- القول بصياغة مختصرة: «منسوخة بآية المواريث»
    value       text,                        -- قيمة آلية إن كان للقول معنى محدد: 'makki' | 'madani' | 'mansukh' | 'muhkam' ...
    madhhab     text,                        -- في آيات الأحكام
    is_rajih    boolean NOT NULL DEFAULT false,
    sort        smallint NOT NULL DEFAULT 0
);
CREATE INDEX aqwal_entry ON aqwal (entry_id);

CREATE TABLE qawl_persons (
    qawl_id    bigint NOT NULL REFERENCES aqwal(id) ON DELETE CASCADE,
    person_id  text NOT NULL REFERENCES core.persons(id),
    mode       text NOT NULL DEFAULT 'qal' CHECK (mode IN ('qal','hukiya','nusiba')),  -- قال، حُكي عنه، نُسب إليه
    PRIMARY KEY (qawl_id, person_id)
);

-- النقول التي تسند المدخل أو قولًا فيه
CREATE TABLE evidence (
    id          bigserial PRIMARY KEY,
    entry_id    bigint NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    qawl_id     bigint REFERENCES aqwal(id) ON DELETE CASCADE,
    naql_id     bigint REFERENCES core.nuqul(id),
    riwaya_id   bigint REFERENCES core.riwayat(id),
    role        text NOT NULL DEFAULT 'asl' CHECK (role IN ('asl','qawl','tarjih','radd','sharh')),
    sort        smallint NOT NULL DEFAULT 0,
    CHECK (num_nonnulls(naql_id, riwaya_id) = 1)
);
CREATE INDEX evidence_entry ON evidence (entry_id);
COMMENT ON TABLE evidence IS 'لا مدخل منشور بلا نقل واحد على الأقل (يفحصه check_publishable)';

-- ---------------------------------------------------------------------
-- 2. أسباب النزول
-- ---------------------------------------------------------------------

CREATE TABLE asbab (
    entry_id        bigint PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
    riwaya_id       bigint REFERENCES core.riwayat(id),   -- الرواية ودرجتها في core
    sigha           text NOT NULL CHECK (sigha IN ('sarih','muhtamil')),
                    -- صريح: «فأنزل الله» / محتمل: «نزلت في كذا» (قد يراد به التفسير)
    event           text,                    -- الحادثة أو السؤال في سطر
    persons_in      text[] NOT NULL DEFAULT '{}',   -- من نزلت فيهم (معرّفات core.persons)
    multiple_note   text CHECK (multiple_note IN ('taaddud_sabab','tikrar_nuzul','tarjih')),
                    -- تعدد السبب والنازل واحد، أو تكرر النزول، أو رُجّح أحدها
    ibra            text                     -- «العبرة بعموم اللفظ»: ما يُستفاد عامًا
);

-- ---------------------------------------------------------------------
-- 3. المكي والمدني وترتيب النزول
--    التصنيف نفسه مدخل نوعه 'makan' بأقواله (value = makki | madani)،
--    والآيات المستثناة مدخل آخر anchor له على تلك الآيات
-- ---------------------------------------------------------------------

CREATE TABLE order_schemes (
    id         serial PRIMARY KEY,
    name       text NOT NULL UNIQUE,         -- 'رواية ابن عباس عند ابن الضريس'، 'مصحف الأزهر'
    book_id    text REFERENCES core.books(id),
    notes      text
);

CREATE TABLE revelation_order (
    scheme_id  int NOT NULL REFERENCES order_schemes(id),
    surah_no   smallint NOT NULL REFERENCES quran.surahs(no),
    order_no   smallint NOT NULL,
    PRIMARY KEY (scheme_id, surah_no),
    UNIQUE (scheme_id, order_no)
);

-- أوائل ما نزل وأواخره، والسفري والحضري، والليلي والنهاري... ظواهر تُعلَّم على المواضع
CREATE TABLE nuzul_tags (
    entry_id   bigint NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    tag        text NOT NULL CHECK (tag IN ('awwal','akhir','safari','hadari','layli','nahari','sayfi','shitai','firashi','samawi')),
    PRIMARY KEY (entry_id, tag)
);

-- ---------------------------------------------------------------------
-- 4. مستوى السورة: الأسماء، والمقاصد (مداخل)، والمقاطع، والموضوعات
-- ---------------------------------------------------------------------

CREATE TABLE surah_names (
    id          serial PRIMARY KEY,
    surah_no    smallint NOT NULL REFERENCES quran.surahs(no),
    name        text NOT NULL,
    kind        text NOT NULL CHECK (kind IN ('tawqifi','ijtihadi','mashhur')),
    entry_id    bigint REFERENCES entries(id),     -- سبب التسمية ونقولها
    sort        smallint NOT NULL DEFAULT 0,
    UNIQUE (surah_no, name)
);

CREATE TABLE section_schemes (
    id         serial PRIMARY KEY,
    name       text NOT NULL UNIQUE,         -- 'تقسيم البقاعي'، 'تقسيم أفنان'
    book_id    text REFERENCES core.books(id)
);

CREATE TABLE sections (
    id          serial PRIMARY KEY,
    scheme_id   int NOT NULL REFERENCES section_schemes(id),
    surah_no    smallint NOT NULL,
    from_ayah   smallint NOT NULL,
    to_ayah     smallint NOT NULL,
    title       text NOT NULL,
    maqsad_entry_id bigint REFERENCES entries(id),
    parent_id   int REFERENCES sections(id),   -- مقطع داخل مقطع
    FOREIGN KEY (surah_no, from_ayah) REFERENCES core.ayahs (surah_no, ayah_no),
    FOREIGN KEY (surah_no, to_ayah)   REFERENCES core.ayahs (surah_no, ayah_no),
    CHECK (to_ayah >= from_ayah)
);
COMMENT ON TABLE sections IS 'مقاطع السورة في كل تقسيم، ومقصد كل مقطع';

-- ---------------------------------------------------------------------
-- 5. الخريطة الموضوعية والقصص
-- ---------------------------------------------------------------------

CREATE TABLE topics (
    id          serial PRIMARY KEY,
    slug        text NOT NULL UNIQUE,
    name        text NOT NULL,
    kind        text NOT NULL DEFAULT 'mawdu' CHECK (kind IN ('mawdu','qissa','mathal','qasam','dua','nida')),
    parent_id   int REFERENCES topics(id),
    description text,
    sort        smallint NOT NULL DEFAULT 0
);
COMMENT ON TABLE topics IS 'شجرة الموضوعات، والقصص (قصة موسى...)، والأمثال والأقسام والأدعية';

CREATE TABLE topic_anchors (
    id          bigserial PRIMARY KEY,
    topic_id    int NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
    surah_no    smallint NOT NULL,
    from_ayah   smallint NOT NULL,
    to_ayah     smallint NOT NULL,
    episode     text,                        -- في القصة: المشهد («الميلاد»، «الخروج»...)
    note        text,
    status      core.review_status NOT NULL DEFAULT 'draft',
    sort        smallint NOT NULL DEFAULT 0,
    FOREIGN KEY (surah_no, from_ayah) REFERENCES core.ayahs (surah_no, ayah_no),
    FOREIGN KEY (surah_no, to_ayah)   REFERENCES core.ayahs (surah_no, ayah_no),
    CHECK (to_ayah >= from_ayah)
);
CREATE INDEX topic_anchors_loc ON topic_anchors (surah_no, from_ayah);

-- ---------------------------------------------------------------------
-- 6. الناسخ والمنسوخ
--    الموضعان anchors بدوريْ nasikh و mansukh، والأقوال (منسوخة/محكمة/مخصوصة) في aqwal
-- ---------------------------------------------------------------------

CREATE TABLE naskh (
    entry_id      bigint PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
    naskh_kind    text CHECK (naskh_kind IN ('hukm','tilawa','hukm_wa_tilawa')),
    nasikh_kind   text CHECK (nasikh_kind IN ('quran','sunna','ijma')),
    nasikh_riwaya_id bigint REFERENCES core.riwayat(id),   -- إن كان الناسخ سنة
    term_note     text   -- «النسخ عند المتقدمين يشمل التخصيص والتقييد»: يبين أي معنى قصده القائل
);

-- ---------------------------------------------------------------------
-- 7. المناسبات، والمتشابه اللفظي، والمشكل، والأحكام، والإعجاز، والفضائل
-- ---------------------------------------------------------------------

CREATE TABLE munasabat (
    entry_id  bigint PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
    scope     text NOT NULL CHECK (scope IN (
                'ayah_ayah',        -- بين آيتين متجاورتين
                'maqta_maqta',      -- بين مقطعين
                'surah_surah',      -- بين سورتين متتاليتين
                'awwal_akhir',      -- بين أول السورة وآخرها
                'ism_maqsad',       -- بين اسم السورة ومقصدها
                'fasila'))          -- بين الآية وفاصلتها
);

CREATE TABLE mutashabih (
    entry_id   bigint PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
    diff_kind  text[] NOT NULL DEFAULT '{}' CHECK (diff_kind <@ ARRAY[
                 'ziyada','naqs','taqdim_takhir','ibdal','tarif_tankir','ifrad_jam','tadhkir_tanith','idgham_fakk']),
    pattern    text                          -- العبارة المشتركة للبحث
);
COMMENT ON TABLE mutashabih IS 'مواضع المتشابه anchors بدور member على مستوى الكلمات، وتوجيه الفرق في evidence من «درة التنزيل» و«ملاك التأويل» و«البرهان» للكرماني';

CREATE TABLE mushkil (
    entry_id  bigint PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
    kind      text NOT NULL CHECK (kind IN ('mawhim_taarud','mushkil_mana','mushkil_aqdi','mushkil_lughawi','mushkil_tarikhi'))
);
COMMENT ON TABLE mushkil IS 'الإشكال في summary، والأجوبة أقوال في aqwal، وطرفا موهم التعارض anchors بدور member';

CREATE TABLE fiqh_abwab (
    id         serial PRIMARY KEY,
    name       text NOT NULL,
    parent_id  int REFERENCES fiqh_abwab(id),
    sort       smallint NOT NULL DEFAULT 0,
    UNIQUE (parent_id, name)
);

CREATE TABLE ahkam (
    entry_id   bigint PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
    bab_id     int REFERENCES fiqh_abwab(id),
    dalala     text CHECK (dalala IN ('nass','zahir','mafhum','isharat'))   -- وجه دلالة الآية على الحكم
);
COMMENT ON TABLE ahkam IS 'المذاهب أقوال في aqwal (madhhab)، ونقولها من الجصاص وابن العربي والقرطبي...';

CREATE TABLE ijaz (
    entry_id   bigint PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
    ijaz_kind  text NOT NULL CHECK (ijaz_kind IN ('bayani','nazmi','tashrii','ghaybi','ilmi','tarikhi')),
    caution    text      -- تنبيه منهجي، لازم في الإعجاز العلمي
);

CREATE TABLE fadail (
    entry_id   bigint PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
    target     text NOT NULL CHECK (target IN ('surah','ayah','group')),
    min_grade  text      -- أعلى درجة لروايات المدخل، تُحسب من core.riwaya_gradings
);
COMMENT ON TABLE fadail IS 'كل فضيلة لها رواية في evidence، ولا تُنشر رواية موضوعة إلا مع بيان حكمها';

-- ---------------------------------------------------------------------
-- 8. روابط بين الآيات (خريطة الأغصان)
-- ---------------------------------------------------------------------

CREATE TABLE link_types (
    code          text PRIMARY KEY,
    name          text NOT NULL,             -- من جهة from
    inverse_name  text,                      -- من جهة to، إن كانت الصلة ذات اتجاه
    directed      boolean NOT NULL DEFAULT true,
    color_token   text,                      -- لون الغصن في الواجهة
    sort          smallint NOT NULL DEFAULT 0
);

INSERT INTO link_types (code, name, inverse_name, directed, sort) VALUES
  ('tafsir',      'تُفسِّرها',          'تفسِّرها آية',        true,  1),
  ('bayan',       'تُبيِّن مجملها',      'مجمل تبيِّنه',         true,  2),
  ('takhsis',     'تخصِّص عمومها',      'عامّ تخصِّصه',         true,  3),
  ('taqyid',      'تقيِّد مطلقها',       'مطلق تقيِّده',         true,  4),
  ('naskh',       'تنسخها',            'منسوخة بها',          true,  5),
  ('taarud',      'يوهم تعارضها',       NULL,                  false, 6),
  ('qissa',       'من القصة نفسها',      NULL,                  false, 7),
  ('mutashabih',  'تشابهها لفظًا',       NULL,                  false, 8),
  ('munasaba',    'تناسبها',            NULL,                  false, 9),
  ('nazir',       'نظيرتها في المعنى',   NULL,                  false, 10);

-- صلة يدوية بين آيتين. إن كانت لها مسألة مفصلة (نسخ، مشكل) فـ entry_id يشير إليها
CREATE TABLE ayah_links (
    id          bigserial PRIMARY KEY,
    type        text NOT NULL REFERENCES link_types(code),
    from_surah  smallint NOT NULL, from_ayah smallint NOT NULL, from_to_ayah smallint,
    to_surah    smallint NOT NULL, to_ayah   smallint NOT NULL, to_to_ayah   smallint,
    entry_id    bigint REFERENCES entries(id) ON DELETE CASCADE,
    note        text,
    status      core.review_status NOT NULL DEFAULT 'draft',
    FOREIGN KEY (from_surah, from_ayah) REFERENCES core.ayahs (surah_no, ayah_no),
    FOREIGN KEY (to_surah, to_ayah)     REFERENCES core.ayahs (surah_no, ayah_no)
);
CREATE INDEX ayah_links_from ON ayah_links (from_surah, from_ayah);
CREATE INDEX ayah_links_to   ON ayah_links (to_surah, to_ayah);

-- الخريطة كاملة: الروابط اليدوية + ما يُستخرج آليًا من النسخ والمتشابه والمشكل والمناسبات والقصص
CREATE VIEW link_graph AS
  SELECT l.type, l.from_surah || ':' || l.from_ayah AS from_key, l.to_surah || ':' || l.to_ayah AS to_key,
         l.entry_id, 'manual' AS origin
  FROM ayah_links l WHERE l.status = 'published'
UNION ALL
  SELECT 'naskh', n.surah_no || ':' || n.from_ayah, m.surah_no || ':' || m.from_ayah, e.id, 'naskh'
  FROM entries e
  JOIN anchors n ON n.entry_id = e.id AND n.role = 'nasikh'
  JOIN anchors m ON m.entry_id = e.id AND m.role = 'mansukh'
  WHERE e.kind = 'naskh' AND e.status = 'published'
UNION ALL
  SELECT CASE e.kind WHEN 'mutashabih' THEN 'mutashabih' WHEN 'mushkil' THEN 'taarud' END,
         a.surah_no || ':' || a.from_ayah, b.surah_no || ':' || b.from_ayah, e.id, e.kind::text
  FROM entries e
  JOIN anchors a ON a.entry_id = e.id AND a.role = 'member'
  JOIN anchors b ON b.entry_id = e.id AND b.role = 'member' AND b.id > a.id
  WHERE e.kind IN ('mutashabih','mushkil') AND e.status = 'published'
UNION ALL
  SELECT 'munasaba', a.surah_no || ':' || a.from_ayah, b.surah_no || ':' || b.from_ayah, e.id, 'munasaba'
  FROM entries e
  JOIN anchors a ON a.entry_id = e.id AND a.role = 'from'
  JOIN anchors b ON b.entry_id = e.id AND b.role = 'to'
  WHERE e.kind = 'munasaba' AND e.status = 'published' AND a.from_ayah IS NOT NULL AND b.from_ayah IS NOT NULL
UNION ALL
  SELECT 'qissa', a.surah_no || ':' || a.from_ayah, b.surah_no || ':' || b.from_ayah, NULL, 'topic:' || t.slug
  FROM topics t
  JOIN topic_anchors a ON a.topic_id = t.id AND a.status = 'published'
  JOIN topic_anchors b ON b.topic_id = t.id AND b.status = 'published' AND b.surah_no <> a.surah_no AND b.id > a.id
  WHERE t.kind = 'qissa';
COMMENT ON VIEW link_graph IS 'أغصان كل آية: تُقرأ في الاتجاهين (from_key أو to_key = الآية المضغوطة)';

-- ---------------------------------------------------------------------
-- 9. صفحة الآية: كل مداخل أفنان التي تغطي آية
-- ---------------------------------------------------------------------

CREATE VIEW ayah_entries AS
SELECT ay.key AS ayah_key, e.id AS entry_id, e.kind, e.title, e.summary, an.role
FROM core.ayahs ay
JOIN anchors an ON an.surah_no = ay.surah_no
  AND (an.from_ayah IS NULL OR ay.ayah_no BETWEEN an.from_ayah AND an.to_ayah)
JOIN entries e ON e.id = an.entry_id AND e.status = 'published';

CREATE VIEW coverage AS
SELECT ayah_key, kind::text AS kind, count(DISTINCT entry_id)::int AS n
FROM ayah_entries
WHERE kind NOT IN ('maqsad','surah_name','makan','fadl') OR role <> 'main'
GROUP BY 1, 2;
COMMENT ON VIEW coverage IS 'ما في أفنان عن كل آية، يُنسخ إلى core.coverage عند النشر. مداخل السورة كلها لا تُعد في كل آية';

-- ---------------------------------------------------------------------
-- 10. فحص النشر، والصلاحيات، والسجل
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION check_publishable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'published' THEN
    IF NOT EXISTS (SELECT 1 FROM afnan.anchors WHERE entry_id = NEW.id) THEN
      RAISE EXCEPTION 'المدخل % بلا موضع في المصحف', NEW.id;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM afnan.evidence WHERE entry_id = NEW.id) THEN
      RAISE EXCEPTION 'المدخل % بلا نقل يسنده', NEW.id;
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER entries_publishable BEFORE INSERT OR UPDATE ON entries
  FOR EACH ROW EXECUTE FUNCTION check_publishable();
CREATE TRIGGER log_entries AFTER INSERT OR UPDATE OR DELETE ON entries
  FOR EACH ROW EXECUTE FUNCTION core.log_change();
CREATE TRIGGER log_aqwal AFTER INSERT OR UPDATE OR DELETE ON aqwal
  FOR EACH ROW EXECUTE FUNCTION core.log_change();

ALTER TABLE entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY read_pub ON entries FOR SELECT USING (status = 'published' OR core.has_role('afnan','editor'));
CREATE POLICY edit     ON entries FOR ALL USING (core.has_role('afnan','editor'))
  WITH CHECK (status NOT IN ('published','reviewed') OR core.has_role('afnan','reviewer'));

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['anchors','aqwal','evidence','asbab','naskh','munasabat','mutashabih',
                           'mushkil','ahkam','ijaz','fadail','nuzul_tags'] LOOP
    EXECUTE format('ALTER TABLE afnan.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY read_pub ON afnan.%I FOR SELECT USING (EXISTS (
                     SELECT 1 FROM afnan.entries e WHERE e.id = entry_id))$p$, t);
    EXECUTE format($p$CREATE POLICY edit ON afnan.%I FOR ALL USING (core.has_role('afnan','editor'))
                     WITH CHECK (core.has_role('afnan','editor'))$p$, t);
  END LOOP;
END $$;
-- (qawl_persons يُضاف إليها مثلها عبر aqwal؛ والجداول المرجعية تُقرأ عامة وتُحرَّر للمحررين)

COMMIT;
