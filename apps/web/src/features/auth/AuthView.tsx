import { FormEvent, useMemo, useState } from "react";
import { login, register } from "../../api/client";
import { User } from "../../types";

type AuthMode = "login" | "register";

type Props = {
  onAuthenticated: (token: string, user: User) => void;
};

function normalizePhone(input: string): string {
  const trimmed = input.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  return hasPlus ? `+${digits}` : digits;
}

function isPhoneValid(phone: string): boolean {
  return /^\+?\d{10,15}$/.test(phone);
}

export function AuthView({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [phoneValue, setPhoneValue] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [acceptedSafetyNotice, setAcceptedSafetyNotice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitLabel = useMemo(
    () => (mode === "login" ? "Войти в PSUgram" : "Создать аккаунт"),
    [mode]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!acceptedSafetyNotice) {
      setError("Подтвердите предупреждение перед продолжением.");
      return;
    }

    const normalizedPhone = normalizePhone(phoneValue);
    if (!isPhoneValid(normalizedPhone)) {
      setError("Введите номер в формате +79991234567 (10-15 цифр).");
      return;
    }

    setLoading(true);

    try {
      const response =
        mode === "login"
          ? await login({ phone: normalizedPhone, password })
          : await register({
              phone: normalizedPhone,
              password,
              displayName: displayName.trim() || undefined
            });

      onAuthenticated(response.token, response.user);
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : "Ошибка запроса";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-layout">
      <div className="ambient-shape ambient-left" />
      <div className="ambient-shape ambient-right" />

      <div className="auth-card">
        <div className="auth-title-block">
          <p className="eyebrow">PSUGRAM WEB MVP</p>
          <h1>Учебный мессенджер PSU</h1>
          <p className="subtitle">
            Регистрация по номеру телефона. Личные чаты и группы в стиле Telegram.
          </p>
        </div>

        <div className="auth-switch">
          <button
            type="button"
            className={mode === "login" ? "active" : ""}
            onClick={() => setMode("login")}
          >
            Вход
          </button>
          <button
            type="button"
            className={mode === "register" ? "active" : ""}
            onClick={() => setMode("register")}
          >
            Регистрация
          </button>
        </div>

        <div className="security-notice" role="note" aria-label="Предупреждение">
          <p className="security-notice-title">Важно</p>
          <p>
            Учебный проект PSU. Не используйте реальные пароли и не отправляйте чувствительные
            данные в сообщения.
          </p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Номер телефона
            <input
              autoComplete="tel"
              placeholder="например: +79991234567"
              value={phoneValue}
              onChange={(event) => setPhoneValue(event.target.value)}
              required
              inputMode="tel"
            />
          </label>

          {mode === "register" ? (
            <label>
              Имя в профиле
              <input
                placeholder="как вас показывать в чатах"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                minLength={2}
                maxLength={32}
              />
            </label>
          ) : null}

          <label>
            Пароль
            <input
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={6}
              maxLength={72}
            />
            <small className="password-warning">
              Используйте отдельный пароль только для этого учебного сервиса.
            </small>
          </label>

          <label className="consent-row">
            <input
              type="checkbox"
              checked={acceptedSafetyNotice}
              onChange={(event) => {
                setAcceptedSafetyNotice(event.target.checked);
                if (error) {
                  setError(null);
                }
              }}
            />
            <span>Я подтверждаю, что понимаю учебный формат проекта.</span>
          </label>

          {error ? <p className="form-error">{error}</p> : null}

          <button className="submit-button" type="submit" disabled={loading || !acceptedSafetyNotice}>
            {loading ? "Подключаемся..." : submitLabel}
          </button>
        </form>
      </div>
    </div>
  );
}
