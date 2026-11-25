# Supabase в SWITCH

Скопируйте `.env.example` в `.env.local` и укажите HTTPS URL проекта и ключ `sb_publishable_…`. Vite читает значения из `import.meta.env`. После изменения перезапустите dev-сервер. URL и публичный ключ попадают в браузерную сборку. Секретный ключ, `service_role`, пароль PostgreSQL и секреты будущих провайдеров хранятся вне frontend.

```sh
pnpm exec node --env-file=.env.local --import tsx scripts/check-supabase.ts
```

Диагностика проверяет Auth и основные прикладные таблицы запросами с публичным ключом и лимитом ноль строк. Для таблиц с данными ожидается отказ анонимному запросу. Авторизованный сквозной сценарий проверяется двумя аккаунтами отдельно.

## Порядок миграций

В SQL Editor применяйте отсутствующие файлы один раз и в указанном порядке. Ответ Data API подтверждает доступность объектов и права. Факт установки конкретной версии проверяется в Dashboard или по журналу ручных запусков.

| Порядок | Файлы | Инструкция |
|---|---|---|
| 1–3 | `20261124120000_create_profiles.sql`, `20261124130000_profile_avatars.sql`, `20261124131000_user_skills.sql` | [Профили, аватары и навыки](PROFILE-SETUP.md) |
| 4 | `20261125120000_public_teaching_catalog.sql` | [Каталог](CATALOG-SETUP.md) |
| Дополнительно | `20261125130000_public_mentor_bio.sql` | [Публичное описание и согласие](CATALOG-SETUP.md#описание-наставника) |
| 5 | `20261125140000_online_messenger.sql` | [Мессенджер](MESSENGER-SETUP.md) |
| 6 | `20261125150000_notification_center.sql` | [Уведомления](NOTIFICATIONS-SETUP.md) |
| 7 | `20261125160000_online_booking.sql` | [Бронирование](BOOKING-SETUP.md) |
| 8 | `20261125170000_switch_hours_wallet.sql` | [Кошелёк и Cron](WALLET-SETUP.md) |
| Дополнительно | `20261125180000_wallet_monetization.sql` | [Подготовка монетизации](WALLET-MONETIZATION.md) |

## GitHub Pages

1. В репозитории откройте **Settings → Pages** и выберите **GitHub Actions**.
2. В **Settings → Secrets and variables → Actions → Variables** задайте репозиторные переменные `VITE_SUPABASE_URL` и `VITE_SUPABASE_PUBLISHABLE_KEY`. Workflow main проверяет обе перед сборкой. Pull request проходит проверки без доступа к этим значениям и без публикации.
3. Проверьте в Supabase точные redirect URL и шаблоны писем по [инструкции Auth](AUTH.md).
4. После публикации проверьте под `/SWITCH/` вход, личный профиль, каталог, сообщения, бронирование и кошелёк. Используйте два тестовых аккаунта и проверьте, что посторонний аккаунт не видит закрытые данные.
