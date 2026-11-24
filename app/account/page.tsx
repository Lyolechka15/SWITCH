import { AppShell } from "../../components/AppShell";
import { SiteLink } from "../../components/SiteLink";

export const dynamic = "force-static";

export default function AccountPage() {
  return (
    <AppShell>
      <main className="product-page account-page">
        <section className="ui-card account-card">
          <h1>Вход и регистрация</h1>
          <p>Вход и регистрация станут доступны после подключения Firebase Authentication на следующем этапе.</p>
          <SiteLink href="/" className="dark-cta">На главную</SiteLink>
        </section>
      </main>
    </AppShell>
  );
}
