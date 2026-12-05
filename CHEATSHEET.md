# Памятка

Всё, что нужно в повседневной работе. Обоснование решений — в
`london-rent-alerts-spec.md`, здесь только команды.

## Воркер

Две джобы, и разделены они не для порядка: у них разные причины падать. `ingest`
зависит от одного хоста, одной сессии Telegram и чужого формата сообщений; `drain`
— только от того, принимает ли Telegram отправку. Сломанный источник не должен
останавливать доставку того, что уже подошло.

```bash
uv run python -m worker ingest                 # прочитать фид, разобрать, сматчить
uv run python -m worker ingest --dry-run       # только обвязка: без сети и без TG_*
uv run python -m worker drain                  # отправить очередь notifications
uv run python -m worker drain --dry-run        # сколько ждёт, не отправляя
uv run python -m worker login                  # войти аккаунтом, напечатать TG_SESSION
```

Для `ingest` нужны `uv sync --extra ingest` (Telethon) и переменные `TG_*` из
`.env.example`. **`TG_READER` обязателен и уникален на аккаунт** — по нему ключуются
курсор в `ingest_cursors` и уникальность по читателю, так что два хоста с одним
именем будут пропускать прочитанное друг другом.

```sql
-- дошло ли сырьё и разбирается ли оно
SELECT status, count(*) FROM source_messages GROUP BY status;

-- на чём спотыкается парсер (растущий счётчик = формат сменился)
SELECT parse_error, count(*) FROM source_messages
 WHERE status = 'unparseable' GROUP BY 1 ORDER BY 2 DESC LIMIT 10;

-- где остановился каждый читатель
SELECT reader, source_key, last_external_id, updated_at FROM ingest_cursors;

-- перепрогнать разбор после правки парсера: сообщения никуда не делись
UPDATE source_messages SET status = 'new', parse_error = NULL WHERE status = 'unparseable';

-- письма самого бота, а не объявления (раз в сутки «пробный период кончился,
-- заплатите»). Ни полей, ни ссылки на портал — разбирать там нечего, поэтому
-- статус 'ignored', и в unparseable такое больше не попадает
SELECT parse_error, count(*) FROM source_messages
 WHERE status = 'ignored' GROUP BY 1 ORDER BY 2 DESC;

-- разметить задним числом то, что уже лежит в unparseable как письмо бота.
-- Только за последнюю неделю имеет смысл: `links` у строк старше KEEP_DAYS_BODIES
-- уже вычищен purge, и отличить письмо от объявления по строке нельзя
UPDATE source_messages SET status = 'ignored'
 WHERE status = 'unparseable'
   AND parse_error = 'no labelled fields; not a listing message'
   AND NOT EXISTS (SELECT 1 FROM unnest(links) AS u(url)
                    WHERE u.url ~* 'rightmove\.co\.uk/properties/'
                                   '|zoopla\.co\.uk/to-rent/details/'
                                   '|openrent\.co\.uk/property-to-rent/');

-- объявления без типа: что ещё ждёт шага types, а что уже смотрели и не нашли
SELECT source_key,
       count(*) FILTER (WHERE type_checked_at IS NULL) AS ждут,
       count(*) FILTER (WHERE type_checked_at IS NOT NULL) AS страница_молчит
  FROM listings
 WHERE property_type IS NULL AND status = 'active'
   AND first_seen_at > now() - interval '7 days'
 GROUP BY 1 ORDER BY 2 DESC;

-- посмотреть заново после правки worker/ingest/kind.py
UPDATE listings SET type_checked_at = NULL
 WHERE property_type IS NULL AND first_seen_at > now() - interval '7 days';
```

Тип объявления фид не присылает вообще: в сообщении нет поля Type, так что из него
выводятся только studio и room. Поэтому в `ingest` есть шаг `types` — он читает тип
из заголовка страницы объявления, в том же документе, который уже качается ради
картинки (`worker/ingest/kind.py`). Zoopla так не читается (403 и Cloudflare), её
объявления получают тип позже, когда в ту же строку пишет скрапер: `insert_listing`
заполняет пустой `property_type` через `COALESCE` (у скрапера curl_cffi, у шага
`types` — обычный клиент).

Объявления приходят двумя дорогами — из фида и от скраперов (`rightmove`,
`zoopla_london`, `spareroom`, `openrent`) — и пишутся под порталом, который их
хостит, так что `UNIQUE (source_key, external_id)` отсекает одно и то же
объявление, пришедшее дважды. Это же значит, что строка одна на двоих: кто увидел
квартиру первым, тот и заполнил поля, а второй дописывает только пустые.

## Тесты

Окружение собирается с обоими экстра. `uv sync` **синхронизирует**, а не докладывает:
`uv sync --extra ingest` в одиночку уберёт `dev`, и `pytest` перестанет находиться.

```bash
uv sync --extra ingest --extra dev             # один раз, и после каждой правки зависимостей
uv run pytest -q                               # все
uv run pytest tests/test_normalize.py -v       # один файл, подробно
uv run pytest -q -k robots                     # по имени
uv run ruff check .                            # линтер
uv run mypy worker                             # типы
```

`tests/test_outbox_db.py` требует настоящий Postgres и без него пропускается —
там проверяется то, чего у заглушки быть не может: уникальный индекс, граница
суток, `ON CONFLICT`, поведение LEFT JOIN. **Базу он затирает**, поэтому только
одноразовый контейнер, никогда не Supabase.

```bash
docker run -d --name pg -e POSTGRES_PASSWORD=x -p 5433:5432 postgres:16-alpine
TEST_DATABASE_URL=postgresql://postgres:x@localhost:5433/postgres uv run pytest tests/test_outbox_db.py -q
docker rm -f pg
```

## Уведомления

Бот: `@BotFather` → `/newbot` → имя и username (обязательно кончается на `bot`).
Токен из ответа — в `.env` как `TELEGRAM_TOKEN`. Свой chat id: написать боту
что-нибудь и открыть `https://api.telegram.org/bot<ТОКЕН>/getUpdates`, взять
`chat.id`.

```bash
uv run python -m worker drain                  # отправить очередь
uv run python -m worker drain --dry-run        # посмотреть сколько ждёт, не отправляя
```

`ingest` и `scrape` только складывают совпадения в очередь — отправляет их `drain`,
отдельным прогоном раз в минуту. Поэтому `drain` полезен сам по себе: повторить
доставку, не перечитывая источники.

```sql
-- очередь и её состояние
SELECT status, count(*) FROM notifications GROUP BY status;

-- сколько придержала доля бесплатного тарифа и кому
SELECT user_id, count(*) FROM notifications
 WHERE status = 'skipped' AND error = 'share'
   AND created_at > now() - interval '24 hours'
 GROUP BY 1 ORDER BY 2 DESC;

-- кому уже отправлена дневная сводка (одна строка на человека в день)
SELECT user_id, day, withheld, sent_at FROM daily_digests ORDER BY sent_at DESC LIMIT 20;

-- почему не ушло
SELECT id, user_id, attempts, error FROM notifications
 WHERE status IN ('queued','failed') ORDER BY created_at DESC LIMIT 20;
```

Состояния строки: `queued` (ждёт), `sent`, `failed` (насовсем — либо ошибка
неповторяемая, либо кончились 5 попыток), `skipped` (получатель недоступен,
остаток его очереди брошен).

## Веб-часть (apps/web)

```bash
cd apps/web
npm install
npm run dev          # http://localhost:3000
npm test             # парсеры формы, команд бота и визарда
npm run typecheck
```

Регистрация вебхука — только после деплоя, Telegram ходит по HTTPS:

```bash
SECRET=$(openssl rand -hex 24)     # он же в TELEGRAM_WEBHOOK_SECRET
curl -s "https://api.telegram.org/bot$TELEGRAM_TOKEN/setWebhook" \
  -d "url=https://<приложение>.vercel.app/api/tg/webhook" \
  -d "secret_token=$SECRET" \
  -d 'allowed_updates=["message","callback_query"]'
curl -s "https://api.telegram.org/bot$TELEGRAM_TOKEN/getWebhookInfo"
```

**`callback_query` в `allowed_updates` обязателен.** Без него Telegram выбрасывает
нажатия кнопок до того, как они дойдут до маршрута: визард отрисуется, кнопки
будут видны, а тап не сделает ничего — и ни в логах приложения, ни в
`getWebhookInfo` про это не будет ни слова. Если визард «не реагирует», проверять
надо это в первую очередь: `getWebhookInfo` должен показывать оба типа.

`secret_token` — вся защита маршрута: URL не секрет, он попадает в логи. Бот
держит ровно один вебхук, поэтому кто поставил последним — тот и владеет.

Меню бота (кнопка ⌘ рядом с полем ввода) ставится из самого бота: отправьте
`/menu` с чата, указанного в `TELEGRAM_ADMIN_CHAT`. Список берётся из `BOT_MENU` в
`apps/web/lib/commands.ts`, то есть из того же файла, что и парсер — меню не может
предложить команду, которой бот не понимает. Повторять безопасно.

```sql
-- незавершённые визарды: начали настройку и ушли
SELECT chat_id, step, updated_at, expires_at FROM wizard_sessions ORDER BY updated_at DESC;

-- что уже сказано про планы (по одной строке на стадию и срок)
SELECT user_id, stage, plan_until, sent_at FROM plan_notices ORDER BY sent_at DESC LIMIT 20;

-- у кого план кончается в ближайшие сутки и предупреждён ли он
-- (предупреждение одно, за час; стадия `day` в старых строках — то, что
-- рассылалось раньше)
SELECT u.id, u.plan, u.plan_until,
       array_agg(n.stage ORDER BY n.stage) FILTER (WHERE n.plan_until = u.plan_until) AS told
  FROM users u LEFT JOIN plan_notices n ON n.user_id = u.id
 WHERE u.plan_until BETWEEN now() AND now() + interval '1 day'
 GROUP BY u.id, u.plan, u.plan_until;
```

```sql
-- кто подписан и на что
SELECT u.id, u.status, s.label, s.backfill_from
  FROM users u LEFT JOIN subscriptions s ON s.user_id = u.id ORDER BY u.id;

-- зависшие pending: форму заполнили, но Start в боте не нажали
SELECT id, created_at, token_expires_at FROM users
 WHERE status = 'pending' AND token_expires_at < now();
```

### Откуда пришёл подписчик

`site_visits` считает посетителей с 0043 и отвечает на «откуда трафик». На
вопрос под ним — «какой из постов дал *подписчика*» — она ответить не может и не
должна: личность посетителя там это хеш, пересаливаемый каждые сутки, поэтому
join из неё в аккаунт невозможен by design.

Поэтому 0073 кладёт шесть фактов на сам аккаунт, в момент отправки формы:
`users.arrived_source`, `arrived_referrer`, `arrived_campaign`, `arrived_city`,
`arrived_region`, `arrived_language`. Всё видно в админке на
`/admin/subscribers/<id>` и уходит второй строкой в опс-чат при регистрации.

Источник читается не из самого POST, а из записи визита за те же сутки: форма
отправляется с нашей же страницы, то есть её собственный Referer — наш домен, и
нормализация дала бы «direct» для каждой регистрации на свете. Хеш визитёра
считается из того же запроса (`visitorKey` в `apps/web/lib/visits.ts` — одна
функция на оба случая, две копии формулы разъехались бы молча), а в строке
визита лежит **первая** страница: `recordVisit` атрибуцию только дозаписывает и
никогда не перезаписывает.

Город, регион и язык берутся прямо из заголовков запроса — это свойства
соединения и браузера, одинаковые на всех запросах визита, поэтому они есть и
тогда, когда строки визита нет вовсе. Нет строки — `arrived_source` остаётся
NULL и показывается прочерком: «direct» означает «открыли без referrer», а не
«не знаем», и путать эти два ответа нельзя. Ничего не бэкфилится — у аккаунтов
до 0073 там NULL честно.

```sql
-- какие посты дают подписчиков, а не просто просмотры
SELECT coalesce(arrived_source, '— не определён') AS came_from,
       arrived_campaign,
       count(*) FILTER (WHERE status = 'active') AS live,
       count(*)                                  AS signups
  FROM users
 WHERE created_at > now() - interval '30 days'
 GROUP BY 1, 2 ORDER BY signups DESC;

-- то же самое рядом с трафиком за тот же период: знаменатель к этой дроби
SELECT source, count(*) AS visitors FROM site_visits
 WHERE day > current_date - 30 GROUP BY 1 ORDER BY 2 DESC;
```

Стирание аккаунта (`erase` в админке) обнуляет город, регион и язык вместе с
chat id: это факты про человека, а строка остаётся только потому, что
финансовая запись обязана пережить право на забвение. `arrived_source`,
`arrived_referrer` и `arrived_campaign` остаются — они про нас, а не про него, и
не называют никого.

## Запуск по расписанию (Windows)

```cmd
scripts\win\install-task.cmd          :: один раз, из админской консоли
schtasks /Run   /TN "home ingest"
schtasks /Query /TN "home ingest" /V /FO LIST
```

Три задачи: `ingest` каждые 5 минут, `drain` каждую минуту, `report` раз в час.
`drain` на своём интервале, а не со сдвигом внутри цикла `ingest`: он отправляет
только то, что уже лежит в очереди, поэтому любая пауза перед ним — чистая
задержка доставки. Параллельные запуски безопасны: `drain` держит advisory-lock в
Postgres, общий с сервером, и тот, кто пришёл вторым, выходит, ничего не отправив.

Интервал живёт в самой задаче. Таблицы расписаний больше нет — два таймера на одно
решение это один лишний, и лишним был тот, которого никто не спрашивал.

Логи: `logs\ingest-ГГГГ-ММ-ДД.log` и `logs\drain-ГГГГ-ММ-ДД.log`.

## Планы и оплата

Лимиты — строки в `plans`, не код. Меняются без деплоя.

```sql
SELECT * FROM plans;

-- цена и длительность
UPDATE plans SET price_pence = 1500, duration_days = 30 WHERE key = 'paid';
-- сколько районов даёт бесплатный (0008 ставит 5 и там, и на платном)
UPDATE plans SET max_districts = 5 WHERE key = 'trial';
```

**Длина триала — своя на каждый мессенджер.** `trial.duration_days` = 7 (Telegram,
миграция 0077), `trial.duration_days_whatsapp` = 1 (0038). NULL во второй колонке
значит «как в `duration_days`», и так на всех остальных планах. Семь против одного
потому, что в Telegram доставка бесплатна, а каждое сообщение в WhatsApp
оплачивается Мете — бесплатная неделя на широком фильтре там была бы счётом за
того, кто может и не подписаться.

Отсчёт идёт от первого алерта, а не от формы (`beginSubscription`), так что неделя
— это неделя алертов, а не неделя ожидания нажатия кнопки. Смена длины действует
только на триалы, начатые после миграции: `plan_notices` ключуется по `plan_until`,
у уже идущего триала срок не двигается. Продлить конкретному человеку — тем же
`UPDATE users ... plan_until` ниже.

```sql
-- длины триала по каналам
SELECT duration_days AS telegram,
       coalesce(duration_days_whatsapp, duration_days) AS whatsapp
  FROM plans WHERE key = 'trial';
```

Выдать план вручную (оплата пришла переводом):

```sql
-- Никаких флагов сбрасывать не надо: plan_notices ключуется по plan_until, так что
-- сдвиг срока сам делает предупреждение за час снова актуальным.
UPDATE users SET plan = 'paid',
       plan_until = greatest(coalesce(plan_until, now()), now()) + interval '14 days'
 WHERE payment_ref = 'LRA-XXXXXX';

INSERT INTO payments (user_id, plan, amount_pence, provider, granted_days, granted_by)
SELECT id, 'paid', 1000, 'bank_transfer', 14, 'manual'
  FROM users WHERE payment_ref = 'LRA-XXXXXX';
```

Или из бота, со своего chat id (`TELEGRAM_ADMIN_CHAT`): `/grant LRA-XXXXXX paid 14`.

```sql
-- кто на чём и до когда
SELECT u.id, u.plan, u.plan_until, u.payment_ref, u.status,
       (SELECT count(*) FROM subscriptions s WHERE s.user_id = u.id AND s.active) AS filters
  FROM users u ORDER BY u.id;

-- истёкшие, но ещё не уведомлённые
SELECT u.id, u.plan_until FROM users u
 WHERE u.plan_until < now()
   AND NOT EXISTS (SELECT 1 FROM plan_notices n
                    WHERE n.user_id = u.id AND n.stage = 'expired'
                      AND n.plan_until = u.plan_until);

-- выручка
SELECT provider, count(*), sum(amount_pence)/100.0 AS pounds FROM payments GROUP BY provider;
```

Истёкший план перестаёт отправлять сам: условие стоит в запросе матчера, а не в
отдельной джобе. Фильтр при этом сохраняется — продление включает алерты обратно.

### Ссылка на оплату

Кнопка «Get full access» в листинге и ссылка из `/pay` — это одна и та же
страница `{SITE}/upgrade?t=<token>`. Диплинка `t.me/<bot>?start=pay` больше нет:
она отправляла боту `/start pay`, тот отвечал прайсом и ссылкой на эту же
страницу — три шага, чтобы сказать одно и то же дважды.

Токен на аккаунт один (`purpose = 'upgrade'`), живёт 36 часов и при каждой выдаче
продлевается, а не перевыпускается — `issueToken` в `lib/plans.ts` и
`upgrade_token` в `worker/store.py` делают это с двух сторон через `greatest`.
Поэтому новое сообщение не убивает кнопку в предыдущем, а воркер и сайт не
отбирают ссылку друг у друга. Если токен всё же умер — `/pay` выдаёт следующий.

```sql
-- живые ссылки на оплату и сколько им осталось
SELECT user_id, purpose, expires_at - now() AS ttl, used_at
  FROM user_tokens WHERE purpose = 'upgrade' ORDER BY expires_at DESC;
```

### Кому вечерняя сводка вообще уходит

На телеграме — только тем, у кого доля меньше ста: сводка существует ради
строки «вот сколько вы не увидели» и кнопки оплаты рядом с ней. У триала и
оплаченного плана доля сто, придержано ничего, и «🔔 3 new listings matched
your filter today» пересказывает три сообщения, которые человек уже получил.
Проверка в `notify_plan_changes` (`worker/pipeline/outbox.py`) — по
`delivery_share`, а не по `paid`: триал не paid, но и не урезан.

Два исключения. Пустой день уходит всем: день без единого сообщения неотличим
от сдохшего бота, а причина обычно в слишком узком фильтре. И ватсап уходит
как уходил — там сводка несёт кнопку «Keep searching», тап по ней открывает
24-часовое окно, и этим она окупается независимо от текста.

Но только тем, у кого за спиной полный день: `daily_digests` требует
`s.backfill_from <= now() - interval '24 hours'` — ровно то окно, по которому
она и считает. Фильтр, заведённый в семь вечера, в восемь получал «nothing
matched your filter today — quiet days happen, /update to widen the rent range
or add an area»: ноль, который взялся из того, что человек только что
подписался, прочитанный как приговор районам, которые он выбрал. Условие по
`backfill_from`, а не по `created_at`, потому что это момент, с которого
листинги вообще стали подходить этому фильтру — и он же сбрасывается правкой
поиска и `/resume`, а там день тоже не состоялся. Проверка по подписке, а не по
человеку: у кого есть недельный фильтр и заведённый вечером, тот про недельный
услышит.

Строка в `daily_digests` пишется в любом случае (её пишет сам запрос
`daily_digests`), так что непосланная сводка — это «сегодня не послали», а не
«пробуем каждую минуту до полуночи». Для неполного дня строки нет вовсе — она
пишется из того же `due`, который его отсеял, так что завтра, когда день
действительно будет, сводка уйдёт.

### Кнопки под сводкой

На телеграме две: «Change search» и «Pause alerts», плюс «Upgrade today for
full access», когда доля меньше ста. «Keep searching» — кнопка ватсапа и только
его: там тап по ней открывает 24-часовое окно, а на телеграме алерты никто не
останавливал — доля продолжает слать свою часть, ровно ту, которую сводка выше
и посчитала, — так что кнопка предлагала возобновить то, что и не прекращалось.
Хендлер `continue` в `apps/web/app/api/tg/webhook/route.ts` оставлен: у всех уже
отправленных сводок кнопка есть, и тап по позавчерашней не должен приводить к
«That message is out of date» и форме регистрации.

### Как доля называется в сообщениях

Вечерняя сводка говорит настоящее число отправленных — оно считается в
`daily_digests` (колонка `sent`), а не выводится из доли, иначе на единственной
строке о том, чего человек не получил, стояла бы почти верная цифра:
«🔒 12 new listings today — you are seeing only 2 of them».

Везде, где числа нет (план истёк, плашка на листинге, прайс на сайте) — процент
как он лежит в `plans.delivery_share`: сейчас «10% of what matches», остаток —
«90%» (0010 поставил 10, 0046 — 20, 0069 вернул 10). Одна и та же доля
называется одинаково в боте и на сайте; была форма «1 in 5», она читается
проще, но доля называется ещё и в прайсе, и одна формулировка везде лучше
лучшей формулировки в одном месте.

### Две доли в `user_entitlement`

`delivery_share` — что доставляется **сейчас**: своя доля плана, пока он жив,
иначе доля по каналу. `lapsed_share` (миграция 0058) — что будет, **когда план
кончится**, независимо от того, кончился он уже или нет: доля сброшенного
тарифа (`plans.delivery_share` у `free`, сейчас 10) на телеграме, 0 на
ватсапе.

Предупреждение за час уходит, пока план ещё живёт, поэтому ему нужна вторая
колонка. С первой живой триал сообщал о себе «доля 100%», из чего текст заключал
«падать некуда» и писал `After that the alerts stop` — ровно обратное тому, ради
чего 0046 и 0069 поставили бесплатный тариф на долю листингов.

Предупреждение одно. За сутки («ends tomorrow») было и удалено: два сообщения об
одном и том же окончании — на одно больше, чем кто-либо просил, а час — то, что
приходит, когда решение уже перед человеком. `claim_plan_notices` больше не
выдаёт стадию `day`; в `plan_notices_stage_ck` она оставлена, потому что уже
отправленные строки — запись того, что отправлялось.

```sql
SELECT user_id, plan, live, delivery_share, lapsed_share
  FROM user_entitlement ORDER BY plan_until;
```

### Лимит сообщений и сколько стоит WhatsApp

Meta берёт деньги за **каждое** сообщение — и за шаблон вне окна, и за
свободный текст внутри. Поэтому (миграция 0063) лимит считается не по алертам,
а по сообщениям: `plans.message_allowance` — 30 на триал, 200 на неделю, 900 на
месяц, на подписчика за его период, и в счёт идут все шесть видов из
`wa_messages.kind` — объявление, вечерняя сводка, чек-ин, уведомление о
тарифе, ответ бота и квитанция с сайта.

**Лимит — свойство канала, а не тарифа.** `user_entitlement` отдаёт
`message_allowance` только аккаунту, у которого основной канал WhatsApp; для
Telegram он NULL, то есть без лимита, что бы ни стояло в строке тарифа (0068).
Так и было на деле — `messages_used` считает `wa_messages`, где лежит только
WhatsApp, — но строка `trial` общая для обоих мессенджеров, так что без этого
гейта триальные 30 достались бы и Telegram, где доставка бесплатна.

Тридцать у триала — это не новое число, а дневной кап `wa_daily_cap`, который
и так бил по всем неплатящим с 0055; WhatsApp-триал живёт один день. Поменялось
то, какая из двух границ работает: кап **придерживает** молча и отпускает в
полночь, а лимит **заканчивает период** — человеку говорят, что случилось, и
дают кнопку.
Выбранный лимит заканчивает период так же, как кончившиеся дни: стадия `spent`
в `plan_notices`, то же сообщение, та же кнопка. И ровно одно сообщение на
период: `spent` и `expired` — два имени одного события, и с 0066
`claim_plan_notices` считает их одним claim'ом на `plan_until`. Вторым оно
больше не придёт — но только если первое действительно доставлено, что и
записывает `plan_notices.delivered_at`; строка сама по себе означает лишь
«попытались», и дедуп по ней отнял бы второй шанс у периода, о котором никому
не сказали.

На практике первым выстреливает `spent`: лимит можно исчерпать только
сообщением, сообщение уходит только внутри 24-часового окна, а drain отстаёт на
пять минут — так что окно ещё открыто и уведомление уходит свободным текстом с
кнопкой. Шаблон остаётся обычному случаю: план, у которого просто кончились
дни.

Про исчерпанный лимит **платного** тарифа приходит алерт в опс-чат — стадия
`allowance` в `costly_whatsapp`, раз на период (ключ `whatsapp_cost_alerts.day`
держит `plan_until`, а не сегодняшнюю дату). Только `priced`, то есть
`wa_week` и `wa_month`: закончившийся триал — это продукт работает, а не
новость. Дневной кап остаётся отдельной стадией `daily`: это то, что делаем мы
неплатящему, и полночь это отпускает.

Журнал пишется в трёх местах и больше нигде: `store.mark_sent` (объявления),
`store.record_wa_message` (всё остальное из воркера) и `sendWhatsApp` в
веб-части через `lib/wa-meter.ts`. Пишется только то, что Meta приняла —
отказ не сообщение и денег не стоит.

Названий тарифа три, цена сейчас одна. Все в `plan_settings` **в миллионных
доллара** — Meta выставляет счёт в долларах, и пересчёт в фунты означал бы
выдуманный курс в роли факта:

* `wa_service_micros` = 22000, то есть $0.022 — свободный текст внутри
  24-часового окна. Это почти всё: очередь держит любой алерт с закрытым окном,
  так что объявление иначе и не уходит.
* `wa_template_micros` = 22000, те же $0.022 (0067) — utility-шаблон. Их
  теперь два: шаблон объявления, который фактически не уходит никогда, и
  уведомление о законченном тарифе, которое Meta на повторном ревью перевела
  из marketing в utility (0070). Отдельная колонка, а не та же самая: это два
  тарифа, которые сегодня равны, а не один тариф с двумя именами.
* `wa_marketing_micros` = 63500, то есть $0.0635 — по нему сейчас не уходит
  ничего. Платит историю: строки уведомлений, отправленные до перевода. Сам
  тариф втрое дороже остальных, и это главная причина, по которой
  `billed_as` вообще существует.

Какой тариф применился, пишет нотифаер в `wa_messages.billed_as` — только он
знает, какой payload ушёл. Для уведомления категория берётся из
`WA_NOTICE_CATEGORY` (по умолчанию `utility`): Meta переклассифицирует шаблоны
сама и в обе стороны, так что это настройка, а не константа. Реальную
категорию надо прочитать у самого шаблона (`fields=name,status,category`) и
выставить переменную по ней.

Чек об оплате — `WA_RECEIPT_TEMPLATE`, **только на Vercel**: Stripe-вебхук
сайта, а не воркера. `tell` смотрит `last_inbound_at` сам и при закрытом окне
уходит шаблоном вместо свободного текста; без переменной чек просто не
отправляется, и в логе написано, что причина — она, а не отказ Meta. Шаблон
несёт quick reply, потому что он достаёт до закрытого окна, но не открывает
его — открывает тап.

Форма кнопки уведомления — `WA_NOTICE_BUTTON`, и это про доставку, а не про
деньги. `url` (по умолчанию) открывает браузер и **не** шлёт нам ничего, так
что 24-часовое окно остаётся закрытым и на момент оплаты: чек отлетает с
131047, а все алерты, за которые человек только что заплатил, ждут в очереди,
пока он сам не напишет. `reply` — это quick reply, то есть входящее сообщение:
окно открывается до оплаты, а вебхук отвечает на тап той же ссылкой на
checkout. Кнопки шаблона декларируются, поэтому переменную и сам шаблон меняют
одним заходом — иначе 132000 на каждой отправке. Подробности в
`docs/whatsapp-live.md`.

```sql
-- сколько мы отправили и на сколько, за календарный месяц по Лондону
SELECT kind, billed_as, count(*), sum(cost_micros) / 1e6 AS dollars
  FROM wa_messages
 WHERE (sent_at AT TIME ZONE 'Europe/London')
       >= date_trunc('month', now() AT TIME ZONE 'Europe/London')
 GROUP BY kind, billed_as ORDER BY 3 DESC;

-- тарифы
SELECT wa_service_micros, wa_marketing_micros, wa_template_micros
  FROM plan_settings;
UPDATE plan_settings SET wa_template_micros = <цена в миллионных доллара>;

-- кто близко к своему лимиту (у недельного плана 200, у месячного 900)
SELECT user_id, messages_used, message_allowance, plan_until
  FROM user_entitlement
 WHERE message_allowance IS NOT NULL
 ORDER BY messages_used DESC LIMIT 20;

-- история после чистки журнала: по дням, навсегда
SELECT day, wa_messages_sent, wa_cost_micros / 1e6 AS dollars
  FROM daily_stats ORDER BY day DESC LIMIT 30;
```

То же самое в админке: панель **WhatsApp this month** на вкладке Subscribers
(месяц календарный и от выбранного сверху периода не зависит) и плитка
**WhatsApp messages** на карточке подписчика.

Ссылка на оплату в этих сообщениях — кнопка (`Action(url=...)`), а не строка с
url: в телеграме inline-кнопка, в ватсапе — его единственная `cta_url`, пока
открыто окно. В тексте url не дублируется; если ссылки нет вовсе, в тексте
остаётся `/pay`.

### Один подарочный день тихому триалу

WhatsApp-триал живёт сутки, и сутки показывают продукт только если алерты
приходят. Кому за весь триал ушло **десять сообщений или меньше** (`GIFT_MESSAGES`
в `worker/pipeline/outbox.py`), тот получает вторым сообщением предложение ещё
одного дня — бесплатно, по кнопке.

Как это устроено:

* предложение едет **после** предупреждения за пять минут до конца (стадия
  `hour`), в том же проходе `drain`. Не вместо него и не на `expired`: на
  WhatsApp окно закрывается вместе с триалом, шаблон под это не покупается
  (`worth_a_template`), так что уведомление об окончании до таких людей всё
  равно не доходит;
* два сообщения, а не одно: ватсап несёт либо одну url-кнопку, либо reply-кнопки,
  и ссылка на оплату занимает первую. Подарок ничего не продаёт;
* кнопка `Extend 1 Day Free` — reply, а не url. Тап это входящее сообщение: он и
  выдаёт день, и открывает 24-часовое окно, в котором этот день будет прожит;
* выдача — один `UPDATE` в `apps/web/lib/gift.ts`: `plan_until = now() + 1 day`,
  `plan_from = now()` (то есть счётчик сообщений обнуляется, снова 30 на период)
  и `trial_gift_at = now()`. Условие `trial_gift_at IS NULL` стоит в `WHERE`, так
  что два тапа подряд дадут день ровно один раз;
* один раз на аккаунт навсегда. Продлённый триал — это новый период, и у него
  будет своё предупреждение в конце; подарка там уже не будет;
* придержанная очередь (`queued_notifications.held`) поедет на ближайшем drain —
  план снова live. У этой группы бэклог маленький по построению, но он есть.

```sql
-- сколько подарков выдано и сколько из них купили план
SELECT count(*) AS подарков,
       count(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM payments p
            WHERE p.user_id = u.id AND p.created_at > u.trial_gift_at
       )) AS купили_после
  FROM users u WHERE u.trial_gift_at IS NOT NULL;

-- кто сейчас живёт на подарочном дне
SELECT u.id, u.trial_gift_at, u.plan_until, e.messages_used
  FROM users u JOIN user_entitlement e ON e.user_id = u.id
 WHERE u.plan = 'trial' AND u.trial_gift_at IS NOT NULL AND e.live;
```

В админке: в списке подписчиков в колонке плана строка `extended trial`, на
карточке — бейдж рядом со статусом и дата подарка в плитке **Plan runs to**
(бейдж только пока человек на триале, дата остаётся навсегда — по ней и видно,
сколько подарков превратилось в оплату).

Счётчики стадии `expire`: `free_day_offered` — предложение ушло,
`free_day_not_offered` — Meta отказала (уровень info: предупреждение перед ним
доставлено, так что будить никого не за чем).

## Команды бота

```
/start         ссылка на форму — единственный способ задать фильтр
/current       текущий фильтр и план
/update        ссылка на форму — открывается с текущими фильтрами
/pay           тарифы и оплата
/stop          удалить фильтр и прекратить отправку
/grant <ref> <plan> <days>   только из TELEGRAM_ADMIN_CHAT
```

Любая ссылка на сайт, которую бот даёт известному ему человеку, несёт токен
`?e=` (`filterUrl` в `lib/plans.ts`). По нему страница узнаёт, кто пришёл:
форма открывается на его текущих критериях, а не на дефолтах, и вместо прайса
показывает «сохранить и вернуться». Токен живёт час и продлевается при каждом
сообщении бота — ссылка из прошлого сообщения не умирает от нового. Обратное
преобразование (критерии → положения ползунков) лежит в `lib/prefill.ts`, рядом
с границами самих контролов.

## Доступность источников и фикстуры


Проба сообщает две независимые вещи: отдаёт ли сайт страницу этой машине и
разрешает ли `robots.txt` её запрашивать. Запрещённый путь не запрашивается, а
помечается пропущенным.

```bash
# Сохранённая страница -> фикстура для коммита. Сохраняет структуру, классы,
# иконки и форматы значений; убирает прозу, фотографии и ссылки.
    -o tests/fixtures/openrent_e14_search.html
```

`snapshots/` в `.gitignore` — сырые страницы остаются на той машине, где скачаны.
Коммитятся только урезанные фикстуры.

## Частота и охват — это данные, не код

Без деплоя и без коммита. Выполнять в Supabase → SQL Editor.

Как часто обращаемся к источнику — это systemd-таймеры, не база: `OnUnitInactiveSec`
в `deploy/systemd/london-home-finder-<job>.timer`. Таблицы `schedules` больше нет,
её удалила миграция 0021.

```sql
-- как быстро внутри одного прогона (запросов в секунду)
UPDATE sources SET config = jsonb_set(config, '{rate_limit_rps}', '0.15')
 WHERE key = 'openrent';

-- приостановить источник: таймер, а не база
--   sudo systemctl disable --now london-home-finder-openrent.timer

-- читать источник, но никому не отправлять (миграция 0060).
-- `enabled` — читаем ли мы его вообще; `announces` — доходит ли найденное
-- до подписчика. Это разные вопросы, и tg-фид — первый источник, которому
-- нужны разные ответы: подписка на него кончается, и единственный способ
-- узнать, покрывают ли скраперы то же самое, — продолжать его читать,
-- ничего при этом не рассылая. Сравнение лежит в listing_sightings.
UPDATE sources SET announces = false WHERE key = 'tg_feed';
UPDATE sources SET announces = true  WHERE key = 'tg_feed';   -- обратно

-- кто сейчас молчит
SELECT key, enabled, announces, health FROM sources ORDER BY key;

-- догоняет ли скрапер фид: `caught_up` — объявления, которые уже лежали
-- в базе от другого ридера, и до которых этот добрался только сейчас.
-- Это ровно те алерты, которые раньше отправлял фид.
SELECT r.job, s.source_key, s.counters->>'caught_up' AS caught_up,
       s.counters->>'new' AS new, s.counters->>'announced' AS announced,
       s.finished_at
  FROM job_stages s JOIN job_runs r ON r.id = s.run_id
 WHERE s.stage = 'scrape' AND s.finished_at > now() - interval '6 hours'
 ORDER BY s.finished_at DESC;

-- расширить охват
UPDATE source_locations SET enabled = true
 WHERE source_key = 'openrent'
   AND location_id IN (SELECT id FROM locations WHERE code IN ('E1', 'SE1'));
```

## Как работают скраперы — семь запросов по порядку

Выполнять в Supabase → SQL Editor. Только читают, ничего не меняют.
Период там, где он есть, задаётся одним `interval` внутри запроса.

Запросы идут в том порядке, в котором двигаются данные, и каждый объясняет
свой участок. Если читать их сверху вниз, получается устройство целиком:
от того, какие районы вообще запрашиваются, до того, что дошло до людей.

```sql
-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║  КАК РАБОТАЮТ СКРАПЕРЫ — семь запросов в том порядке, в котором идут     ║
-- ║  данные. Каждый только читает, ничего не меняет.                        ║
-- ╚══════════════════════════════════════════════════════════════════════════╝
--
-- Путь одного объявления, целиком:
--
--   subscriptions            кто-то выбрал район E14
--        ↓                   → только выбранные районы вообще запрашиваются
--   source_sweeps            с какого момента следим за E14 на этом портале
--        ↓                   → всё, что было до этого момента, не новость
--   job_runs / job_stages    прогон: хост, статус, трафик, счётчики
--        ↓
--   listings                 сама квартира (UNIQUE source_key + external_id)
--        ↓
--   listing_sightings        кто её увидел и когда — фид или скрапер
--        ↓
--   listings.duplicate_of    та же квартира с другого портала помечается
--        ↓                   → и гасится, если подписчик не просил копии
--        ↓
--   notifications            что реально ушло людям (UNIQUE user_id + listing_id)


-- ═════════════════ 1. Что вообще запрашивается ═══════════════════════════
--
-- Скраперы читают НЕ весь Лондон. Список районов берётся из живых подписок:
-- район, который никто не выбрал, не стоит ни одного запроса. Поэтому если
-- объявлений нет — первым делом смотреть сюда, а не в логи.
--
-- Тот же запрос, что worker выполняет перед каждым обходом.
SELECT upper(area) AS district,
       count(DISTINCT s.user_id) AS subscribers
  FROM subscriptions s
  CROSS JOIN LATERAL jsonb_array_elements_text(
      coalesce(s.criteria->'areas'->'postcode_districts', '[]'::jsonb)
  ) AS area
 WHERE s.active
 GROUP BY 1
 ORDER BY 2 DESC, 1;


-- ═════════════════ 2. Состояние наблюдения по районам ════════════════════
--
-- Две даты на район, и они отвечают на РАЗНЫЕ вопросы. Это центральная идея
-- всей конструкции:
--
--   settled_at — с какого момента мы следим. Не двигается. Решает, что
--                считать новостью: объявление, появившееся раньше этой даты,
--                не анонсируется никогда. Именно поэтому первый взгляд на
--                район молчит — иначе новый подписчик получил бы весь
--                стоячий рынок сразу.
--
--   swept_at   — когда читали в последний раз. Двигается каждый прогон.
--                Решает, насколько глубоко листать. Пока это было одной
--                колонкой, район, отслеживаемый с августа, пролистывал
--                август заново на каждом прогоне.
--
-- Что смотреть: «ещё не анонсирует» — нормально для района, добавленного
-- минуту назад, и ненормально для района, который в списке неделю.
-- «Не читался давно» при работающем таймере означает, что район не попал в
-- бюджет прогона (25 районов за раз) или портал отказывает.
SELECT sw.source_key,
       sw.district,
       to_char(sw.settled_at AT TIME ZONE 'Europe/London', 'DD Mon HH24:MI')
           AS watching_since,
       to_char(sw.swept_at   AT TIME ZONE 'Europe/London', 'DD Mon HH24:MI')
           AS last_read,
       CASE WHEN sw.swept_at IS NULL THEN 'ни разу'
            ELSE age(now(), sw.swept_at)::text END          AS read_ago,
       -- Сколько объявлений этого района уже лежит от этого источника.
       (SELECT count(*) FROM listings l
         WHERE l.source_key = sw.source_key
           AND upper(l.postcode_district) = sw.district)     AS listings_stored
  FROM source_sweeps sw
 ORDER BY sw.source_key, sw.district;


-- ═════════════════ 3. Прогоны: где, чем кончились, сколько мегабайт ══════
--
-- job_runs — один прогон задачи. job_stages — стадия внутри него; у портальных
-- читателей стадия называется 'scrape' и несёт source_key, и ВСЕ счётчики
-- трафика лежат там, а не в прогоне.
--
-- Что значат счётчики:
--   districts  сколько районов взято в этот прогон (бюджет — 25)
--   read       сколько из них реально прочитано. Ноль при непустом refused —
--              прогон не принёс ничего и записывается degraded, сколько бы
--              отказов это ни было: zoopla_london обходит одно имя, так что
--              один отказ — это весь прогон
--   seen       сколько объявлений портал показал всего
--   new        из них незнакомых нам
--   stored     сколько строк реально записано (new минус копии)
--   sent       сколько поставлено в очередь на отправку — и вот это главное:
--              stored без sent означает район, который ещё дочитывается
--   mb         ровно то, что прошло по сети в сжатом виде (счётчик libcurl),
--              а не размер распакованных страниц — разница десятикратная
--   window_from  только у spareroom: с какой страницы ленты начался этот
--              прогон. Читатель крутит окно из 60 страниц по 6 за прогон, так
--              что эта цифра должна меняться от прогона к прогону; если она
--              стоит на месте — значит прогоны попадают в один пятиминутный
--              слот, то есть таймер не тикает
--   mb_proxy   сколько из этого ушло через резидентский прокси: эту цифру
--              сверять со счётом DataImpulse
--   refused    портал отказал; смотреть address_refused рядом
--   part_read  район недочитан до конца (сработал предел на число страниц) —
--              такой район НЕ отмечается прочитанным, иначе пропущенное
--              ушло бы как новое на следующем прогоне
--
-- Период — в `interval` ниже.
SELECT coalesce(r.host, '(до 0044)')                        AS host,
       r.job,
       to_char(r.started_at AT TIME ZONE 'Europe/London', 'DD Mon HH24:MI:SS')
           AS started_london,
       r.trigger,
       r.status,
       round(extract(epoch FROM r.finished_at - r.started_at))::int AS secs,
       round((s.counters->>'bytes')::numeric / 1048576, 2)  AS mb,
       round((s.counters->>'proxy_bytes')::numeric / 1048576, 2) AS mb_proxy,
       (s.counters->>'districts')::int                      AS districts,
       (s.counters->>'districts_read')::int                 AS read,
       (s.counters->>'seen')::int                           AS seen,
       (s.counters->>'new')::int                            AS new,
       (s.counters->>'stored')::int                         AS stored,
       (s.counters->>'announced')::int                       AS sent,
       nullif((s.counters->>'duplicate')::int, 0)           AS duplicates,
       nullif((s.counters->>'refused')::int, 0)             AS refused,
       nullif((s.counters->>'district_partial')::int, 0)    AS part_read,
       s.counters->'refused_this_address'                   AS address_refused,
       -- Прогон может кончиться degraded и не записать r.error — причина тогда
       -- только в job_events. Без второго LATERAL вы видели бы «degraded» без
       -- объяснения.
       coalesce(nullif(left(r.error, 200), ''), e.message)  AS error
  FROM job_runs r
  LEFT JOIN LATERAL (
      SELECT js.counters FROM job_stages js
       WHERE js.run_id = r.id AND js.stage = 'scrape'
         AND (r.job = 'portals' OR js.source_key = r.job)
       ORDER BY js.started_at LIMIT 1
  ) AS s ON true
  LEFT JOIN LATERAL (
      SELECT je.message FROM job_events je
       WHERE je.run_id = r.id AND je.level IN ('error', 'warn')
       ORDER BY je.id DESC LIMIT 1
  ) AS e ON true
 WHERE r.started_at > now() - interval '24 hours'
   AND r.job IN ('rightmove', 'zoopla', 'zoopla_london', 'spareroom', 'openrent',
                 'onthemarket', 'portals')
 ORDER BY r.started_at DESC;


-- ═════════════════ 3б. Почему отказали: challenge или блок ══════════════
--
-- Главный запрос, когда zoopla_london деградирует. Zoopla стоит за Cloudflare,
-- и 403 от неё бывает двух совершенно разных видов:
--
--   cf-mitigated=challenge  Cloudflare отдал интерактивный челлендж, который
--                           curl не проходит. Сам по себе отпускает: ждать и
--                           смотреть, держится ли это часами или это всплеск.
--   нет cf-mitigated вовсе   репутация exit-адреса — нужен другой адрес.
--   retry-after=N            портал сам назвал паузу; до 10 секунд воркер её
--                           соблюдает, больше — переносит на следующий прогон.
--
-- Где это лежит. Счётчик `refusal_detail` писался до 2 ноября 2026, пока его
-- читал минтер clearance; минтера больше нет, и счётчик больше не пишется.
-- Заголовки по-прежнему сохраняются — `Refused` вклеивает их в своё сообщение,
-- и sweep пишет его в `job_events` как warn. Разница, про которую надо знать:
-- это ОДНА строка на прогон, первая, а не до десяти. Двадцать пять копий
-- одного предложения информацией не были, но и посчитать отказы внутри одного
-- прогона по этому больше нельзя — только прогоны, в которых они были.
SELECT to_char(r.started_at AT TIME ZONE 'Europe/London', 'DD Mon HH24:MI') AS run,
       r.status,
       (s.counters->>'exit_port')::int                      AS exit_port,
       (s.counters->>'fallback_exit_port')::int             AS fb_port,
       (s.counters->>'fallback_requests')::int              AS fb_reqs,
       (s.counters->>'exit_rotations')::int                 AS rotations,
       (s.counters->>'probes_skipped')::int                 AS probes_saved,
       (s.counters->>'refused')::int                        AS refusals,
       e.message                                            AS why
  FROM job_runs r
  JOIN job_stages s ON s.run_id = r.id AND s.stage = 'scrape'
  LEFT JOIN LATERAL (
      SELECT je.message FROM job_events je
       WHERE je.run_id = r.id AND je.level = 'warn'
         AND je.message LIKE '%answered%from %'
       ORDER BY je.id LIMIT 1
  ) AS e ON true
 WHERE r.job = 'zoopla_london'
   AND r.started_at > now() - interval '24 hours'
   AND s.counters ? 'refused'
 ORDER BY r.started_at DESC;


-- Та же картина одной цифрой: чего именно больше за сутки. Считаются ПРОГОНЫ
-- с таким отказом, а не сами отказы — см. оговорку выше про одну строку на
-- прогон. Для «насколько плохо» рядом стоит сумма счётчика `refused`.
SELECT date_trunc('hour', r.started_at AT TIME ZONE 'Europe/London') AS hour,
       count(*) FILTER (WHERE e.message LIKE '%cf-mitigated=challenge%') AS challenge,
       count(*) FILTER (WHERE e.message LIKE '%answered 403 %'
                          AND e.message NOT LIKE '%cf-mitigated%')       AS blocked,
       count(*) FILTER (WHERE e.message LIKE '%answered 429 %')          AS rate_limited,
       count(*) FILTER (WHERE e.message LIKE '%never answered%')         AS no_answer,
       count(*)                                                          AS runs,
       sum((s.counters->>'refused')::int)                                AS refusals
  FROM job_runs r
  JOIN job_stages s ON s.run_id = r.id AND s.stage = 'scrape'
  JOIN LATERAL (
      SELECT je.message FROM job_events je
       WHERE je.run_id = r.id AND je.level = 'warn'
         AND je.message LIKE '%answered%from %'
       ORDER BY je.id LIMIT 1
  ) AS e ON true
 WHERE r.job = 'zoopla_london'
   AND r.started_at > now() - interval '24 hours'
 GROUP BY 1 ORDER BY 1 DESC;


-- Доходило ли до второго провайдера, и во что он обошёлся.
--
-- `fallback_requests` появляется в счётчиках ТОЛЬКО когда первый пул истратил
-- весь свой бюджет и всё равно не взял страницу. Раз в неделю — один плохой
-- exit; каждый прогон — у вендора что-то сломалось, и это разговор с
-- вендором, а не правка кода. Трафик считается отдельно: `proxy_bytes` — это
-- счёт DataImpulse, `fallback_bytes` — счёт Smart Proxy, и смешивать их
-- нельзя, иначе ни один из двух счетов не сверить.
--
-- Пусто во всех строках = `SCRAPE_PROXY_FALLBACK` не заполнен, маршрута нет.
SELECT date_trunc('day', r.started_at AT TIME ZONE 'Europe/London') AS day,
       r.job,
       count(*)                                                      AS runs,
       count(*) FILTER (WHERE s.counters ? 'fallback_requests')       AS fell_back,
       count(*) FILTER (WHERE s.counters ? 'fallback_requests'
                          AND r.status = 'ok')                        AS rescued,
       sum((s.counters->>'fallback_requests')::int)                   AS reqs,
       pg_size_pretty(sum((s.counters->>'proxy_bytes')::bigint))       AS primary_bill,
       pg_size_pretty(coalesce(sum((s.counters->>'fallback_bytes')::bigint), 0))
                                                                      AS second_bill
  FROM job_runs r
  JOIN job_stages s ON s.run_id = r.id AND s.stage = 'scrape'
 WHERE r.started_at > now() - interval '7 days'
   AND r.job IN ('rightmove', 'zoopla_london', 'spareroom', 'openrent', 'onthemarket')
 GROUP BY 1, 2 ORDER BY 1 DESC, 2;


-- Работает ли вообще sticky-сессия. `exit_port` обязан СТОЯТЬ на месте от
-- прогона к прогону, пока портал отдаёт: в этом весь смысл. Если он меняется
-- каждый прогон при rotations = 0 — значит память не доживает до следующего
-- процесса, то есть сломан StateDirectory, и порталы тут ни при чём.
SELECT (s.counters->>'exit_port')::int                       AS exit_port,
       count(*)                                              AS runs,
       count(*) FILTER (WHERE r.status = 'ok')               AS ok,
       min(r.started_at AT TIME ZONE 'Europe/London')::time(0) AS first_seen,
       max(r.started_at AT TIME ZONE 'Europe/London')::time(0) AS last_seen
  FROM job_runs r
  JOIN job_stages s ON s.run_id = r.id AND s.stage = 'scrape'
 WHERE r.job = 'zoopla_london'
   AND r.started_at > now() - interval '24 hours'
   AND s.counters ? 'exit_port'
 GROUP BY 1 ORDER BY first_seen;


-- ═════════════════ 4. Сводка по машинам и читателям ══════════════════════
--
-- Rightmove отдаёт серверу напрямую. Zoopla отвечает адресу сервера 403, а
-- OpenRent — 405, поэтому они либо стоят в планировщике на Windows, либо идут
-- через резидентский прокси. SpareRoom отдаёт напрямую и прокси ему запрещён в
-- коде: mb_proxy у него обязан быть нулём, а непустой `refused_and_pinned` в
-- счётчиках стадии означает, что он начал отказывать адресу сервера и прогон
-- сознательно не пошёл платить. Здесь видно, что где крутится и во что
-- обходится.
SELECT coalesce(r.host, '(до 0044)')                        AS host,
       r.job,
       count(*)                                              AS runs,
       count(*) FILTER (WHERE r.status = 'ok')               AS ok,
       count(*) FILTER (WHERE r.status = 'degraded')         AS degraded,
       count(*) FILTER (WHERE r.status = 'failed')           AS failed,
       count(*) FILTER (WHERE r.status = 'skipped_locked')   AS skipped,
       round(100.0 * count(*) FILTER (WHERE r.status = 'ok')
                   / nullif(count(*), 0))                    AS ok_pct,
       round(sum((s.counters->>'bytes')::numeric) / 1048576, 1)       AS mb_total,
       round(sum((s.counters->>'proxy_bytes')::numeric) / 1048576, 1) AS mb_proxy,
       round(avg((s.counters->>'bytes')::numeric) / 1048576, 2)       AS mb_per_run,
       sum((s.counters->>'stored')::int)                     AS stored,
       sum((s.counters->>'announced')::int)                  AS sent,
       to_char(max(r.started_at) AT TIME ZONE 'Europe/London', 'DD Mon HH24:MI')
           AS last_run
  FROM job_runs r
  LEFT JOIN LATERAL (
      SELECT js.counters FROM job_stages js
       WHERE js.run_id = r.id AND js.stage = 'scrape'
         AND (r.job = 'portals' OR js.source_key = r.job)
       ORDER BY js.started_at LIMIT 1
  ) AS s ON true
 WHERE r.started_at > now() - interval '24 hours'
   AND r.job IN ('rightmove', 'zoopla', 'zoopla_london', 'spareroom', 'openrent',
                 'onthemarket', 'portals')
 GROUP BY 1, 2
 ORDER BY 1, 2;


-- ═════════════════ 5. Жизнь одного объявления ════════════════════════════
--
-- Самый наглядный запрос: берёт последние 30 объявлений и показывает, кто их
-- увидел, кто первым, копия ли это и ушло ли кому-нибудь.
--
-- Тонкость, без которой ничего не понять: для Rightmove и Zoopla фид и скрапер
-- пишут в ОДНУ строку. У listings есть UNIQUE (source_key, external_id), а
-- Telegram-фид и скрапер извлекают один и тот же id — фид из ссылки
-- rightmove.co.uk/properties/93625473, скрапер из поля id на странице поиска.
-- Вставка идёт ON CONFLICT DO UPDATE, поэтому второй, кто пришёл, ничего не
-- создаёт. Отсюда же следует, что двойного уведомления быть не может.
--
-- Именно поэтому существует listing_sightings: строка не помнит, кто её нашёл.
SELECT l.id,
       l.source_key,
       l.postcode_district                                  AS district,
       l.price_pcm,
       l.bedrooms,
       to_char(l.first_seen_at AT TIME ZONE 'Europe/London', 'DD Mon HH24:MI')
           AS first_seen,
       -- Кто её видел, в порядке появления.
       (SELECT string_agg(g.reader || ' ' ||
                to_char(g.first_at AT TIME ZONE 'Europe/London', 'HH24:MI:SS'),
                ' → ' ORDER BY g.first_at)
          FROM listing_sightings g WHERE g.listing_id = l.id)  AS who_saw_it,
       -- Копия с другого портала? Тогда никому не отправляется.
       l.duplicate_of,
       CASE WHEN l.image_url IS NULL THEN 'нет' ELSE 'есть' END AS photo,
       (SELECT count(*) FROM notifications n WHERE n.listing_id = l.id)
           AS queued_for,
       (SELECT count(*) FROM notifications n
         WHERE n.listing_id = l.id AND n.status = 'sent')    AS actually_sent
  FROM listings l
 ORDER BY l.first_seen_at DESC
 LIMIT 30;


-- ═════════════════ 6. Фид против скраперов ═══════════════════════════════
--
-- Можно ли выключить Telegram-источник. Группировка по id объявления НА
-- ПОРТАЛЕ, а не по строке в базе: у Rightmove и Zoopla это одна строка, а у
-- фид и скрапер одного портала пишут в одну строку, поэтому сама строка не
-- говорит, кто увидел объявление первым — это знает только listing_sightings.
--
-- Решает дело колонка missed_in_our_districts. «Только фид» само по себе
-- ничего не значит: объявление в районе, который никто не выбрал, скрапер не
-- смотрит по замыслу. Промах — это то, что фид нашёл, а скрапер нет, в районе,
-- который скрапер читает. Устойчивый ноль там — основание выключать фид.
--
-- Задним числом ничего не восстановлено: до появления listing_sightings никто
-- не записывал, кто увидел объявление, поэтому период раньше начала учёта
-- покажет ноль не потому, что промахов не было.
WITH covered AS (
    SELECT DISTINCT upper(area) AS code
      FROM subscriptions s
      CROSS JOIN LATERAL jsonb_array_elements_text(
          coalesce(s.criteria->'areas'->'postcode_districts', '[]'::jsonb)
      ) AS area
     WHERE s.active
),
fam AS (
    SELECT l.id, l.external_id,
           l.source_key                                     AS portal,
           upper(l.postcode_district)                       AS district
      FROM listings l
     WHERE l.first_seen_at > now() - interval '24 hours'
),
saw AS (
    SELECT f.portal, f.external_id,
           bool_or(f.district IN (SELECT code FROM covered)) AS in_covered,
           min(g.first_at) FILTER (WHERE g.reader =  'tg_feed') AS feed_at,
           min(g.first_at) FILTER (WHERE g.reader <> 'tg_feed') AS scraper_at
      FROM fam f
      LEFT JOIN listing_sightings g ON g.listing_id = f.id
     GROUP BY f.portal, f.external_id
)
SELECT portal,
       count(*)                                              AS listings,
       count(*) FILTER (WHERE feed_at IS NOT NULL AND scraper_at IS NOT NULL)
           AS both_saw,
       count(*) FILTER (WHERE feed_at IS NOT NULL AND scraper_at IS NULL)
           AS feed_only,
       count(*) FILTER (WHERE feed_at IS NOT NULL AND scraper_at IS NULL
                          AND in_covered)                    AS missed_in_our_districts,
       count(*) FILTER (WHERE feed_at IS NULL AND scraper_at IS NOT NULL)
           AS scraper_only,
       count(*) FILTER (WHERE scraper_at < feed_at)          AS scraper_was_first,
       count(*) FILTER (WHERE feed_at < scraper_at)           AS feed_was_first,
       -- Положительное значение — скрапер позже. Читатель, который находит
       -- всё, но на пять минут позже, для уведомлений заменой не является.
       round(percentile_cont(0.5) WITHIN GROUP (
           ORDER BY extract(epoch FROM scraper_at - feed_at)
       ))::int                                               AS median_lead_secs
  FROM saw
 WHERE feed_at IS NOT NULL OR scraper_at IS NOT NULL
 GROUP BY portal
 ORDER BY portal;


-- ═════════════════ 7. Что дошло до людей, и от кого ══════════════════════
--
-- Конец пути. notifications имеет UNIQUE (user_id, listing_id) и вставку с
-- ON CONFLICT DO NOTHING — это и есть гарантия, что одна квартира не уйдёт
-- человеку дважды, даже если её нашли и фид, и скрапер.
--
-- Копии между порталами по умолчанию сюда не попадают: матчер гасит
-- duplicate_of IS NOT NULL (match._check_duplicate), и в счётчиках стадии
-- match это withheld_as_duplicate. Но это выбор подписчика — тумблер «не
-- присылать дубликаты» на форме, включённый по умолчанию; у кого в criteria
-- стоит send_duplicates: true, тому копия уходит, так что строка с
-- duplicate_of здесь больше не невозможна.
SELECT l.source_key,
       n.channel,
       n.status,
       count(*)                                              AS notifications,
       count(DISTINCT n.user_id)                             AS people,
       count(DISTINCT n.listing_id)                          AS listings,
       to_char(max(n.sent_at) AT TIME ZONE 'Europe/London', 'DD Mon HH24:MI')
           AS last_sent
  FROM notifications n
  JOIN listings l ON l.id = n.listing_id
 WHERE n.created_at > now() - interval '24 hours'
 GROUP BY 1, 2, 3
 ORDER BY 1, 2, 3;
```

## Чистка (`purge`)

Единственная джоба, которая **удаляет** строки. Таймер один раз в сутки, в 01:00
(`deploy/systemd/london-home-finder-purge.timer`). Вся политика — в одном месте,
в `RULES` в `worker/pipeline/purge.py`; менять срок хранения значит менять там
константу, а не запрос.

```bash
uv run python -m worker purge --dry-run   # сколько бы удалилось, ничего не удаляя
uv run python -m worker purge             # удалить
```

| Что | Срок | Почему так |
| --- | --- | --- |
| `users` со статусом `pending` | до конца дня регистрации | заполнил форму, в мессенджер не нажал. Не тронет того, у кого подтверждён канал, есть платёж, есть отправленный алерт или платный тариф |
| `listings` | 60 дней **по `last_seen_at`** | не по дате появления: `listings` — это и есть память дедупа у скраперов, и удаление объявления, которое ещё висит на портале, разошлёт его всем второй раз как новое |
| `notifications` | 60 дней, кроме текущего оплаченного периода | исключение по `plan_from` — иначе исказилась бы история доставки внутри периода |
| `wa_messages` | 60 дней, кроме текущего оплаченного периода | то же исключение, и по более важной причине: по этой таблице считается лимит 900 сообщений. Итоги за сутки остаются в `daily_stats.wa_messages_sent` и `wa_cost_micros` |
| `source_messages` | 60 дней по `stored_at` | самый тяжёлый текст в базе |
| `source_messages.body` и `links` | **7 дней**, строка остаётся | единственное правило, которое не удаляет, а обнуляет. Строка весит 3.2 КБ и почти всё это текст, который читает только `parse` — через минуты после записи и больше никогда. Что с сообщением стало, стоит двух месяцев и 200 байт; сам текст — недели на разбор полётов. `status = 'new'` не трогается ни в каком возрасте: такую строку парсер ещё не видел |
| `site_visits` | 60 дней | суточные итоги остаются в `daily_stats.visitors` |
| `job_runs` (+ `job_stages`, `job_events` каскадом) | **7 дней** | было 30, и эти 30 дней занимали 206 МБ из 521 МБ базы при лимите 500 МБ. Замер 2026-12-05: 3184 прогона в сутки (не 1400, как считалось), 2.49 стадии и 2.07 события на прогон — около 2.25 КБ на прогон, то есть **7 МБ в день**. Неделя — это и есть глубина, на которую что-то реально расследуют |

Не чистится никогда: `payments` и `admin_actions` (деньги и аудит),
`daily_stats` / `district_days` / `daily_digests` (ради них и можно удалять
сырьё), `source_seen_ids` и `source_sweeps` (это состояние, а не история —
удалённый вотермарк означает перечитывание района с нуля).

Сверх правил в таблице лог прогонов ужался ещё с двух сторон, в `worker/obs/log.py`:
в `job_events` попадают только `warn` и `error` (всё остальное идёт в stdout и
забывается), а прогон, который ничего не нашёл, **не пишет ни одной строки** —
строка `job_runs` откладывается до первого `count()`, первого предупреждения или
финала хуже `ok`. Панель Events в админке из-за этого показывает только проблемы,
а прогон, убитый по OOM до первой единицы работы, не оставляет висящего
`running`.

Удаляет пачками по 2000 строк с потолком 100 000 на правило за прогон: первый
прогон на непочищенной базе разложится на несколько ночей и не упадёт в
statement timeout. Границы считаются в запросе от полуночи по Лондону, так что
часовой пояс сервера решает только когда работать, а не что считать вчерашним.

```sql
-- что джоба удалила за последние ночи
SELECT started_at::date AS night, counters
  FROM job_runs WHERE job = 'purge' ORDER BY id DESC LIMIT 7;
```

## Осмотр базы

```sql
-- сколько чего лежит
SELECT 'sources' AS t, count(*) FROM sources
UNION ALL SELECT 'locations',        count(*) FROM locations
UNION ALL SELECT 'source_locations', count(*) FROM source_locations
UNION ALL SELECT 'listings',         count(*) FROM listings
UNION ALL SELECT 'notifications',    count(*) FROM notifications
UNION ALL SELECT 'job_runs',         count(*) FROM job_runs;

-- текущий охват
SELECT sl.source_key, l.code, l.tfl_zone_min, l.tfl_zone_max
  FROM source_locations sl JOIN locations l ON l.id = sl.location_id
 WHERE sl.enabled ORDER BY sl.source_key, l.code;

-- последние прогоны
SELECT id, job, trigger, status,
       to_char(started_at, 'YYYY-MM-DD HH24:MI') AS started,
       round(extract(epoch FROM finished_at - started_at)::numeric, 1) AS seconds,
       counters
  FROM job_runs ORDER BY id DESC LIMIT 10;

-- что происходило в последнем прогоне
SELECT stage, source_key, status, counters FROM job_stages
 WHERE run_id = (SELECT max(id) FROM job_runs) ORDER BY id;

SELECT level, stage, source_key, message, ctx FROM job_events
 WHERE run_id = (SELECT max(id) FROM job_runs) ORDER BY ts;

-- проблемы по всем прогонам
SELECT ts, level, source_key, message FROM job_events
 WHERE level IN ('warn', 'error') ORDER BY ts DESC LIMIT 20;

-- состояние источников и какая схема извлечения действует
SELECT s.key, s.health, s.health_note, p.version, p.strategy, p.created_by
  FROM sources s
  LEFT JOIN parse_schemas p
    ON p.source_key = s.key AND p.status IN ('active', 'pinned')
 ORDER BY s.key;

-- свежие объявления (пусто, пока стадии пайплайна не реализованы)
SELECT source_key, external_id, price_pcm, bedrooms, postcode_district,
       available_from, first_seen_at
  FROM listings WHERE status = 'active'
 ORDER BY first_seen_at DESC LIMIT 20;
```

## Настройка на новой машине

```bash
git clone <repo> && cd new-home-finder
uv sync --extra dev
cp .env.example .env          # затем вписать в .env строку подключения
uv run pytest -q
```

Миграции по порядку, через Supabase → SQL Editor: `db/migrations/0001_init.sql`,
`0002_rightmove.sql`, `0003_rls.sql`, и так до последней — на сегодня
`0077_a_telegram_week.sql`. Затем:

```bash
uv run python scripts/seed_locations.py --enable SE16,SE8,E14
```

## Секреты

`.env.example` — шаблон, лежит в git, значения всегда пустые. `.env` — настоящие
значения, в git не попадает. В CI значения приходят из GitHub Secrets, а не из
файла.

Значение из `.env` применяется только если переменная ещё не задана в окружении —
поэтому устаревший файл не может подменить рабочий секрет.

Если секрет всё же попал в коммит — меняйте его. Удалить строку недостаточно:
история git постоянна, и значение уже покинуло машину.

## Разбор неполадок

| Симптом | Причина |
|---|---|
| `DATABASE_URL is not set` | нет `.env` рядом с `pyproject.toml`, либо переменная пустая |
| `failed to resolve host 'db.<ref>.supabase.co'` | прямой хост Supabase отдаёт только IPv6. Работает там, где IPv6 есть, и перестаёт, когда его не стало — без единого изменения у нас. Нужен **session pooler** |
| `password authentication failed` | пароль не закодирован; `@ # / ? :` в пароле нужно кодировать процентами |
| `permission denied for table ...` | подключение не под владельцем таблиц; нужна строка подключения, а не anon-ключ |
| джоба не запускалась сама | расписание держит systemd: `systemctl list-timers "london-home-finder*"` |
| статус прогона `skipped_locked` | другой прогон держит advisory lock по этой задаче и источнику |
| статус прогона `degraded` | стадия сообщила о проблеме, либо стадии ещё заглушки |
| источник пропущен, `health=blocked` | размыкатель в паузе; срок в `sources.health_until` |
| источник пропущен, `health=broken` | схема извлечения сломалась и не починилась; пометка «снято» намеренно приостановлена |

## Строка подключения к Supabase

Берите **session pooler**, а не прямой хост и не transaction pooler:

```
postgresql://postgres.<ref>:<пароль>@aws-0-<регион>.pooler.supabase.com:5432/postgres
```

Supabase → Project Settings → Database → Connection string → **Session pooler**.
Скопируйте строку целиком: регион в имени хоста угадать нельзя.

Три варианта, и разница между ними не косметическая:

| Что | Порт | Годится |
|---|---|---|
| `db.<ref>.supabase.co` | 5432 | нет — только IPv6, отваливается без предупреждения |
| `...pooler.supabase.com` **session** | **5432** | **да** |
| `...pooler.supabase.com` transaction | 6543 | нет для воркера — см. ниже |

Transaction pooler ломает `advisory_lock`. Воркер берёт **сессионную** блокировку
`pg_try_advisory_lock`, чтобы два прогона не наложились; через transaction pooler
она берётся на том бэкенде, который обслужил запрос, и отпускается в момент,
которым никто не управляет. Блокировка отвечает «взял» и не охраняет ничего —
это хуже, чем её отсутствие.

Для вебхука на Vercel transaction pooler как раз правильный: там нет сессионных
блокировок, а соединений много и они короткие. То есть у воркера и у веба
`DATABASE_URL` может и должен различаться портом.

## Оповещения о поломках

Два независимых канала, и это не дублирование — они ловят разное.

**`scripts/report.py`** ищет проблемы **в базе**: тишину в фиде, рост
`unparseable`, неразгребаемую очередь. Ловит то, что сломалось *внутри*
работающей системы.

**`scripts/win/run-job.cmd`** шлёт в ops-чат при любом ненулевом коде выхода,
через `curl`, не касаясь базы. Ловит то, из-за чего не работает сам воркер:
недоступная база, отозванная сессия Telegram, сломанный venv.

Второй появился потому, что первый в такой ситуации молчит по той же причине,
по которой всё остальное не работает: **тревога о хранилище не может жить в
хранилище**. Один день простоя не был виден нигде, кроме кода возврата, за
которым никто не следил.

Одно сообщение на джобу в час — задача бежит каждые 5 минут, и без ограничения
за вечер пришло бы пятьдесят одинаковых. Метка лежит в `%TEMP%` и в её имени
записан час, поэтому арифметики с датами нет и чистить нечего.

Проверить, что работает — сломайте нарочно:

```cmd
:: временно испортить строку подключения
scripts\win\run-job.cmd drain
```

Должно прийти сообщение с последними строками ошибки. Второй запуск в тот же час
ничего не пришлёт — так и задумано. Сбросить ограничение:

```cmd
del %TEMP%\home-alert-*.flag
```

## Цены в Stripe

`plans.stripe_price_id` — это **идентификатор** Price, который генерирует Stripe, а
не сумма. Выглядит как `price_1QxYzAbCdEfGhIjKlMnOpQrS`; придумать нельзя, только
скопировать.

Dashboard → Product catalogue → **+ Add product**:

1. Название, например `1 week of alerts`
2. **One-off**, не Recurring — продаём фиксированный период, который покупают
   заново. Подписка Stripe положила бы график продлений в два места, их и наше.
3. Сумма, валюта GBP
4. Сохранить → в блоке **Pricing** у строки с ценой своя кнопка копирования
   (или ⋯ → Copy price ID) → оттуда `price_1QxYz…`

**Не `prod_…`** — это идентификатор продукта, а не цены. Продукт это папка, цена
это то, что в ней лежит и что продаётся. Дашборд показывает id продукта на более
заметном месте, поэтому его и копируют. Checkout на него ответит «No such price»;
у нас теперь проверка формы, которая скажет это словами.

```sql
-- Telegram
UPDATE plans SET stripe_price_id = 'price_…' WHERE key = 'week';
UPDATE plans SET stripe_price_id = 'price_…' WHERE key = 'month';
-- WhatsApp (цена своя, потому что Meta берёт деньги за каждое сообщение)
UPDATE plans SET stripe_price_id = 'price_…' WHERE key = 'wa_week';
UPDATE plans SET stripe_price_id = 'price_…' WHERE key = 'wa_month';
```

Без этого страница честно скажет «not set up for card payment yet» — не отдаст
ошибку Stripe, которая винит покупателя.

### Что продаётся сейчас

Четыре плана, по два на мессенджер. Таблица — источник правды, поэтому смотреть
её, а не этот список:

```sql
SELECT key, display_name, channel, duration_days,
       price_pence / 100.0 AS "£", message_allowance,
       stripe_price_id IS NOT NULL AS "есть test id",
       stripe_price_id_live IS NOT NULL AS "есть live id"
  FROM plans WHERE enabled AND price_pence > 0 ORDER BY channel, price_pence;
```

На сегодня: Telegram — £4.99 неделя и £9.99 месяц, сообщения не считаются;
WhatsApp — £6.99 неделя на 200 сообщений (миграция 0064) и £19.99 месяц на 900
(0039 и 0063). Лимит сообщений есть только на WhatsApp: там каждое сообщение
оплачивается Мете, и он заканчивает оплаченный период так же, как кончившиеся
дни. Добавить план — это строка в `plans` плюс Price в обоих аккаунтах Stripe;
ни воркер, ни сайт плана по имени не знают.

### Две ловушки

**Test и live — разные идентификаторы.** Цена из тестового режима в живом не
существует. При переходе на живой меняются оба `stripe_price_id`, плюс
`STRIPE_SECRET_KEY`, плюс вебхук заводится заново. Забыть половину легко.

**Сумма в Stripe и `price_pence` никем не сверяются.** Страница показывает нашу
колонку, списывает Stripe по своей цене. Разойдутся — человеку покажут £5 и спишут
£10. Сверить один раз:

```sql
SELECT key, price_pence / 100.0 AS "показываем £", stripe_price_id
  FROM plans WHERE stripe_price_id IS NOT NULL;
```
