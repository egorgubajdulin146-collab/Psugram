import { FormEvent, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Paper,
  PasswordInput,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title
} from "@mantine/core";
import {
  IconAlertTriangle,
  IconLock,
  IconMessageCircle2,
  IconPhone,
  IconUser
} from "@tabler/icons-react";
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
    () => (mode === "login" ? "Войти" : "Создать аккаунт"),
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
    <Box className="auth-layout">
      <section className="auth-product-panel" aria-label="О PSUgram">
        <Title order={1}>Учебный мессенджер PSU</Title>

        <SimpleGrid cols={{ base: 2, sm: 2 }} spacing="sm" className="auth-feature-grid">
          <div className="auth-feature">
            <span>Защищённые токены</span>
          </div>
          <div className="auth-feature">
            <span>Учебный формат</span>
          </div>
          <div className="auth-feature">
            <span>Живой realtime</span>
          </div>
          <div className="auth-feature">
            <span>Аккуратный интерфейс</span>
          </div>
        </SimpleGrid>

        <div className="security-notice">
          <p>
            <strong>Важно!</strong> Это учебный проект. Не используйте свои личные пароли и не отправляйте
            чувствительные данные в сообщениях.
          </p>
        </div>
      </section>

      <Paper className="auth-card" shadow="xl">
        <Stack gap="lg">
          <Box className="auth-card-heading">
            <Title order={2}>
              {mode === "login" ? "С возвращением" : "Новый аккаунт"}
            </Title>
            <Text c="dimmed" size="sm" mt={4}>
              {mode === "login"
                ? "Войдите по номеру телефона и продолжайте переписку."
                : "Создайте профиль, чтобы открыть личные чаты и группы."}
            </Text>
          </Box>

          <SegmentedControl
            fullWidth
            value={mode}
            onChange={(value) => {
              setMode(value as AuthMode);
              setError(null);
            }}
            data={[
              { label: "Вход", value: "login" },
              { label: "Регистрация", value: "register" }
            ]}
          />

          <form onSubmit={handleSubmit}>
            <Stack gap="md">
              <TextInput
                label="Номер телефона"
                autoComplete="tel"
                placeholder="+79991234567"
                value={phoneValue}
                onChange={(event) => setPhoneValue(event.target.value)}
                required
                inputMode="tel"
                leftSection={<IconPhone size={18} stroke={1.8} />}
              />

              {mode === "register" ? (
                <TextInput
                  label="Имя в профиле"
                  placeholder="как вас показывать в чатах"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  minLength={2}
                  maxLength={32}
                  leftSection={<IconUser size={18} stroke={1.8} />}
                />
              ) : null}

              <PasswordInput
                label="Пароль"
                description="Используйте отдельный пароль только для этого учебного сервиса."
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={6}
                maxLength={72}
                leftSection={<IconLock size={18} stroke={1.8} />}
              />

              <Checkbox
                checked={acceptedSafetyNotice}
                onChange={(event) => {
                  setAcceptedSafetyNotice(event.target.checked);
                  if (error) {
                    setError(null);
                  }
                }}
                label="Я подтверждаю, что понимаю учебный формат проекта."
              />

              {error ? (
                <Alert color="red" variant="light" icon={<IconAlertTriangle size={18} stroke={1.8} />}>
                  {error}
                </Alert>
              ) : null}

              <Button
                type="submit"
                size="md"
                fullWidth
                loading={loading}
                disabled={!acceptedSafetyNotice}
                leftSection={<IconMessageCircle2 size={18} stroke={1.8} />}
              >
                {submitLabel}
              </Button>
            </Stack>
          </form>

          <Text size="xs" c="dimmed" ta="center">
            PSUgram хранит токен входа локально и не просит лишних разрешений до записи медиа.
          </Text>
        </Stack>
      </Paper>
    </Box>
  );
}
