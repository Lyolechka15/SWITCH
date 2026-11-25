"use client";

import { useEffect, useState, type FormEvent } from "react";
import { authErrorText, normalizedDisplayName } from "../lib/authService";
import { AppShell } from "./AppShell";
import { useAuth } from "./AuthState";
import { siteHref } from "./siteRoutes";
import { SiteLink } from "./SiteLink";

type FormMode = "login" | "signup" | "recover";
const actions = {
  login: "Войти", signup: "Зарегистрироваться", recover: "Отправить ссылку",
};

export function AccountView() {
  const auth = useAuth();
  const [mode, setMode] = useState<FormMode>("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [signup, setSignup] = useState({ email: "", first: "", last: "" });
  const [verification, setVerification] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const goHome = auth.mode === "real" && auth.sessionReady && !!auth.user && !auth.recovery;
  useEffect(() => {
    if (goHome) window.location.replace(siteHref("/", import.meta.env.BASE_URL));
  }, [goHome]);

  function scheduleResend() {
    setResendAt(Date.now() + 60_000);
    setRemaining(60);
  }
  useEffect(() => {
    if (!resendAt) return;
    const timer = window.setInterval(() => {
      setRemaining(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
      if (Date.now() >= resendAt) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [resendAt]);

  async function resendCode() {
    if (!auth.service || !verification || Date.now() < resendAt || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await auth.service.resend(verification);
      scheduleResend();
      setNotice("Запрошен новый код. Проверьте почту.");
    } catch (failure) { setError(authErrorText(failure)); }
    finally { setBusy(false); }
  }

  function changeMode(next: FormMode) {
    setMode(next);
    setError("");
    setNotice("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth.service || busy) return;
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    const first = normalizedDisplayName(String(fields.get("firstName") ?? ""));
    const last = normalizedDisplayName(String(fields.get("lastName") ?? ""));
    const name = normalizedDisplayName(`${first} ${last}`);
    if (!auth.recovery && mode === "signup" && verification) {
      const code = String(fields.get("code") ?? "").trim();
      if (!/^\d{6}$/.test(code)) return setError("Введите шестизначный код.");
      setBusy(true);
      try {
        await auth.service.verifySignup(verification, code);
      } catch (failure) { setError(authErrorText(failure)); }
      finally { setBusy(false); }
      return;
    }
    const newPassword = auth.recovery || mode === "signup";

    if (!auth.recovery && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return setError("Укажите корректный адрес электронной почты.");
    }
    if (!auth.recovery && mode === "signup" && (!first || !last || name.length > 100)) {
      return setError("Введите имя и фамилию. Вместе они должны занимать не более 100 символов.");
    }
    if (newPassword && (password.length < 8 || new TextEncoder().encode(password).length > 72)) {
      return setError("Введите пароль от 8 символов, не длиннее 72 байт.");
    }
    if (newPassword && password !== fields.get("confirmation")) return setError("Пароли не совпадают.");
    if (!auth.recovery && mode === "login" && !password) return setError("Введите пароль.");

    setBusy(true);
    try {
      if (auth.recovery) {
        await auth.service.changePassword(password);
        auth.finishRecovery();
        setNotice("Пароль обновлён.");
      } else if (mode === "login") {
        await auth.service.signIn(email, password);
      } else if (mode === "signup") {
        const signedIn = await auth.service.signUp(email, password, name);
        if (!signedIn) {
          setSignup({ first, last, email });
          setVerification(email);
          scheduleResend();
          setNotice("Введите шестизначный код из письма.");
        }
      } else if (mode === "recover") {
        await auth.service.recover(email);
        setNotice("Если аккаунт существует, на указанный адрес придёт письмо для восстановления.");
      }
      form.reset();
    } catch (failure) {
      if (mode === "login" && failure && typeof failure === "object" && "code" in failure && failure.code === "email_not_confirmed") {
        setMode("signup");
        setSignup(current => ({ ...current, email }));
        setVerification(email);
        setResendAt(0);
        setRemaining(0);
      }
      setError(authErrorText(failure));
    } finally {
      setBusy(false);
    }
  }

  const loading = auth.mode === "loading" || (auth.mode === "real" && !auth.sessionReady);
  const real = auth.mode === "real";
  const codeStep = !auth.recovery && mode === "signup" && !!verification;
  const showForm = real && !loading && !goHome;

  return <AppShell>
    <main className="product-page account-page">
      <section className="ui-card account-card">
        <h1>{auth.recovery ? "Новый пароль" : "Вход и регистрация"}</h1>
        {loading && <p role="status">Проверяем сессию…</p>}
        {auth.mode === "demo" && <p>Вход недоступен в этой сборке.</p>}
        {goHome && <p role="status">Открываем главную…</p>}
        {(error || (!goHome && !notice && auth.authError)) && <p role="alert">{error || auth.authError}</p>}
        {notice && <p role="status">{notice}</p>}
        {showForm && <>
          {!auth.recovery && <div className="tabs feature-tabs" role="group" aria-label="Действия с аккаунтом">
            {([["login", "Вход"], ["signup", "Регистрация"], ["recover", "Восстановление"]] as const)
              .map(([key, label]) => <button key={key} type="button" aria-pressed={mode === key} disabled={busy}
                className={mode === key ? "active" : ""} onClick={() => changeMode(key)}>{label}</button>)}
          </div>}
          <form key={auth.recovery ? "new-password" : codeStep ? "code" : mode} className="feature-form" noValidate onSubmit={submit}>
            {!auth.recovery && mode === "signup" && !codeStep && <div className="form-columns">
              <label>Имя<input name="firstName" autoComplete="given-name" defaultValue={signup.first} maxLength={49}/></label>
              <label>Фамилия<input name="lastName" autoComplete="family-name" defaultValue={signup.last} maxLength={50}/></label>
            </div>}
            {codeStep && <><p>Код для <strong>{verification}</strong></p>
              <label>Код подтверждения<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}/></label></>}
            {!auth.recovery && !codeStep && <label>Электронная почта<input name="email" type="email" autoComplete="email" defaultValue={signup.email} maxLength={254}/></label>}
            {!codeStep && (auth.recovery || mode === "signup" || mode === "login") &&
              <label>{auth.recovery ? "Новый пароль" : "Пароль"}<input name="password" type="password"
                autoComplete={auth.recovery || mode === "signup" ? "new-password" : "current-password"}/></label>}
            {!codeStep && (auth.recovery || mode === "signup") && <label>Повторите пароль<input name="confirmation" type="password" autoComplete="new-password"/></label>}
            <button type="submit" className="feature-button primary-feature-button" disabled={busy}>
              {busy ? "Подождите…" : auth.recovery ? "Сохранить новый пароль" : codeStep ? "Подтвердить код" : actions[mode]}
            </button>
            {codeStep && <div className="feature-actions">
              <button type="button" className="feature-button" disabled={busy || remaining > 0} onClick={() => void resendCode()}>
                {remaining > 0 ? `Отправить снова через ${remaining} с` : "Отправить код снова"}
              </button>
              <button type="button" className="feature-button" disabled={busy} onClick={() => {
                setVerification(""); setError(""); setNotice("");
              }}>Исправить email</button>
            </div>}
          </form>
        </>}
        {!loading && !goHome && <div className="feature-actions account-actions">
          <SiteLink href="/" className="feature-button">На главную</SiteLink>
        </div>}
      </section>
    </main>
  </AppShell>;
}
