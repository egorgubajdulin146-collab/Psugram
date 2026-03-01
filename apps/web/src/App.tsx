import { useEffect, useState } from "react";
import { me } from "./api/client";
import { AuthView } from "./features/auth/AuthView";
import { ChatShell } from "./features/chat/ChatShell";
import { User } from "./types";

const AUTH_TOKEN_KEY = "psugram_token";

export default function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(AUTH_TOKEN_KEY));
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);

  useEffect(() => {
    async function restoreSession() {
      if (!token) {
        setCurrentUser(null);
        setLoadingSession(false);
        return;
      }

      try {
        const response = await me(token);
        setCurrentUser(response.user);
      } catch {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        setToken(null);
        setCurrentUser(null);
      } finally {
        setLoadingSession(false);
      }
    }

    void restoreSession();
  }, [token]);

  function handleAuthenticated(nextToken: string, nextUser: User) {
    localStorage.setItem(AUTH_TOKEN_KEY, nextToken);
    setToken(nextToken);
    setCurrentUser(nextUser);
    setLoadingSession(false);
  }

  function handleLogout() {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setToken(null);
    setCurrentUser(null);
    setLoadingSession(false);
  }

  if (loadingSession) {
    return <div className="session-loader">Загружаем профиль...</div>;
  }

  if (!token || !currentUser) {
    return <AuthView onAuthenticated={handleAuthenticated} />;
  }

  return (
    <ChatShell
      token={token}
      user={currentUser}
      onUserUpdate={setCurrentUser}
      onLogout={handleLogout}
    />
  );
}
