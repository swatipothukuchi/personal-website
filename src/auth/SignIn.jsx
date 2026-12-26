import { useState } from "react";
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup,
} from "firebase/auth";

const MESSAGES = {
  "auth/invalid-credential": "Email or password is incorrect.",
  "auth/wrong-password": "Email or password is incorrect.",
  "auth/user-not-found": "Email or password is incorrect.",
  "auth/email-already-in-use": "An account with this email already exists. Sign in instead.",
  "auth/weak-password": "Use a password with at least 6 characters.",
  "auth/invalid-email": "That email address doesn't look right.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed": "No connection. Check your internet and try again.",
  "auth/operation-not-allowed": "This sign-in method isn't turned on in Firebase yet.",
  "auth/unauthorized-domain": "This web address isn't on the project's list of authorized domains (Firebase console → Authentication → Settings).",
};

/** Email/password or Google sign-in for any Firebase auth instance. */
export default function SignInForm({ auth, title, blurb, allowSignup = true, googleOnly = false }) {
  const [mode, setMode] = useState("signin");
  const [f, setF] = useState({ email: "", password: "" });
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const run = async (fn) => {
    setErr(""); setInfo(""); setBusy(true);
    try { await fn(); } catch (e) { if (e?.code !== "auth/popup-closed-by-user") setErr(MESSAGES[e?.code] || "Sign-in didn't work. Try again."); }
    setBusy(false);
  };
  const submit = () => run(() => (mode === "signin"
    ? signInWithEmailAndPassword(auth, f.email.trim(), f.password)
    : createUserWithEmailAndPassword(auth, f.email.trim(), f.password)));

  const google = () => run(() => signInWithPopup(auth, new GoogleAuthProvider()));

  if (googleOnly) return (
    <div className="panel p-6 w-full" style={{ maxWidth: "25rem" }}>
      <div className="labname">{title}</div>
      {blurb && <p className="muted" style={{ marginTop: 4 }}>{blurb}</p>}
      {err && <p className="err">{err}</p>}
      <button className="btn btn-primary mt-4 w-full justify-center" disabled={busy} onClick={google}>Continue with Google</button>
    </div>
  );

  return (
    <div className="panel p-6 w-full" style={{ maxWidth: "25rem" }}>
      <div className="labname">{title}</div>
      {blurb && <p className="muted" style={{ marginTop: 4 }}>{blurb}</p>}
      <div className="grid gap-3 mt-4">
        <label><span className="lbl">Email</span><input className="inp" type="email" value={f.email} onChange={set("email")} autoComplete="email" /></label>
        <label><span className="lbl">Password</span>
          <input className="inp" type="password" value={f.password} onChange={set("password")}
            autoComplete={mode === "signin" ? "current-password" : "new-password"} onKeyDown={(e) => e.key === "Enter" && submit()} />
        </label>
      </div>
      {err && <p className="err">{err}</p>}
      {info && <p className="muted" style={{ fontSize: "0.875rem" }}>{info}</p>}
      <button className="btn btn-primary mt-4 w-full justify-center" disabled={busy} onClick={submit}>{mode === "signin" ? "Sign in" : "Create account"}</button>
      <button className="btn mt-2 w-full justify-center" disabled={busy} onClick={google}>Continue with Google</button>
      <div className="flex justify-between mt-4" style={{ fontSize: "0.875rem" }}>
        {allowSignup
          ? <button className="btn btn-ghost btn-sm" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setErr(""); }}>{mode === "signin" ? "Create an account" : "Have an account? Sign in"}</button>
          : <span />}
        {mode === "signin" && <button className="btn btn-ghost btn-sm" onClick={() => run(async () => {
          if (!f.email.trim()) { setErr("Type your email above first."); return; }
          await sendPasswordResetEmail(auth, f.email.trim());
          setInfo("If an account exists for that email, a reset link is on its way.");
        })}>Forgot password</button>}
      </div>
    </div>
  );
}
