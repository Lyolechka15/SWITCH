import type { SupabaseClient } from "@supabase/supabase-js";
import { siteHref } from "../components/siteRoutes";

export function accountRedirect(origin: string, base: string) {
  return new URL(siteHref("/account", base), origin).href;
}

export function normalizedDisplayName(name: string) {
  return name.trim().replace(/\s+/gu, " ");
}

const errors: Record<string, string> = {
  invalid_credentials: "Проверьте электронную почту и пароль.",
  email_not_confirmed: "Подтвердите электронную почту кодом из письма.",
  user_already_exists: "Если аккаунт уже существует, войдите или восстановите пароль.",
  weak_password: "Пароль не соответствует требованиям безопасности.",
  same_password: "Новый пароль должен отличаться от предыдущего.",
  over_email_send_rate_limit: "Слишком много запросов. Повторите попытку позже.",
  over_request_rate_limit: "Слишком много запросов. Повторите попытку позже.",
  otp_expired: "Код неверный или просрочен. Проверьте его или запросите новый.",
  otp_disabled: "Подтверждение кодом сейчас недоступно.",
  validation_failed: "Проверьте введённые данные.",
  email_address_invalid: "Укажите корректный адрес электронной почты.",
  email_address_not_authorized: "Почтовый сервис проекта пока не разрешает отправку на этот адрес.",
  signup_disabled: "Регистрация временно отключена.",
  session_not_found: "Сессия завершилась. Войдите снова.",
  reauthentication_needed: "Войдите снова, чтобы продолжить.",
};

export function authErrorText(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  return typeof code === "string" && Object.hasOwn(errors, code)
    ? errors[code] : "Не удалось выполнить запрос. Проверьте подключение и повторите попытку.";
}

export function authService(client: SupabaseClient, redirectTo: string) {
  return {
    async signUp(email: string, password: string, name: string) {
      const { data, error } = await client.auth.signUp({
        email, password, options: { emailRedirectTo: redirectTo, data: { display_name: normalizedDisplayName(name) } },
      });
      if (error) throw error;
      return !!data.session;
    },
    async verifySignup(email: string, token: string) {
      if (!/^\d{6}$/.test(token)) throw new Error("Введите шестизначный код.");
      const { data, error } = await client.auth.verifyOtp({ email, token, type: "email" });
      if (error) throw error;
      if (!data.session) throw new Error("SESSION_REQUIRED");
    },
    async signIn(email: string, password: string) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async signOut() {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw error;
    },
    async resend(email: string) {
      const { error } = await client.auth.resend({ type: "signup", email, options: { emailRedirectTo: redirectTo } });
      if (error) throw error;
    },
    async recover(email: string) {
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
    },
    async changePassword(password: string) {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
    },
  };
}
