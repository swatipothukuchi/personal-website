import { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, CLOUD, SITE_TITLE } from "./firebase";
import { StoreProvider } from "./lib/store";
import SignInForm from "./auth/SignIn";
import Shell from "./Shell";

export default function App() {
  const [user, setUser] = useState(CLOUD ? undefined : null);
  useEffect(() => (auth ? onAuthStateChanged(auth, setUser) : undefined), []);

  if (CLOUD && user === undefined) return <Centered><p className="muted">Loading…</p></Centered>;
  if (CLOUD && !user) return <Centered><SignInForm auth={auth} title={SITE_TITLE} googleOnly blurb="One click on each device. It remembers you after that." /></Centered>;
  return <Root user={user} />;
}

function Root({ user }) {
  const [toast, setToast] = useState(null);
  const timer = useRef();
  const notify = useCallback((msg, tone) => {
    setToast({ msg, tone });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 4000);
  }, []);
  return (
    <StoreProvider uid={user?.uid || null} notify={notify}>
      <Shell user={user} notify={notify} />
      {toast && <div className={`toast ${toast.tone === "bad" ? "bad" : ""}`} role="status">{toast.msg}</div>}
    </StoreProvider>
  );
}

export function Centered({ children }) {
  return <div className="flex items-center justify-center p-6" style={{ minHeight: "100vh" }}>{children}</div>;
}
