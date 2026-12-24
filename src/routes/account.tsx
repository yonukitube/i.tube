import { Link, createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { field, primary, secondary } from "@/components/modal";
import { Shell } from "@/components/shell";
import { api } from "@/lib/api";
import { errorText, useI18n } from "@/lib/i18n";
import { useSite } from "@/lib/site-store";

export const Route = createFileRoute("/account")({
  component: AccountPage,
});

type Pending = { step: "setup" | "code"; ticket: string; secret?: string; qr?: string };

function AccountPage() {
  const { t } = useI18n();
  const navigate = Route.useNavigate();
  const user = useSite((state) => state.user);
  const refresh = useSite((state) => state.refresh);
  const [creating, setCreating] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!pending) {
        setPending(await api<Pending>("POST", creating ? "register" : "login", { username, password }));
        setPassword("");
      } else {
        const result = await api<{ recovery?: string[] }>("POST", "verify", { ticket: pending.ticket, code });
        setPending(null);
        if (result.recovery) setRecovery(result.recovery);
        await refresh();
        if (!result.recovery) await navigate({ to: "/", search: { cat: "all" } });
      }
    } catch (problem) {
      setError(errorText(t, problem));
      if ((problem as { code?: string }).code === "ticket_expired") setPending(null);
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  const title = recovery ? t.recoveryTitle : pending ? (pending.step === "setup" ? t.setupTitle : t.codeTitle) : creating ? t.signUp : t.signIn;

  return (
    <Shell>
      <div className="mx-auto my-6 max-w-md rounded-2xl bg-elevated p-5 ring-1 ring-line">
        <h1 className="mb-4 text-lg font-medium">{title}</h1>
        {recovery ? (
          <>
            <p className="text-sm text-muted">{t.recoveryBody}</p>
            <ul dir="ltr" className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-bg p-3 text-center font-mono text-sm">
              {recovery.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" className={secondary} onClick={() => void navigator.clipboard?.writeText(recovery.join("\n"))}>
                {t.copyCodes}
              </button>
              <button type="button" className={primary} onClick={() => setRecovery(null)}>{t.codesSaved}</button>
            </div>
          </>
        ) : user ? (
          <div className="flex flex-wrap gap-2">
            <Link to="/upload" className={primary}>{t.upload}</Link>
            <Link to="/channel/$channelId" params={{ channelId: user.id }} className={secondary}>{t.myChannel}</Link>
          </div>
        ) : (
          <form className="flex flex-col gap-3" onSubmit={submit}>
            {!pending ? (
              <>
                <input className={field} value={username} onChange={(e) => setUsername(e.target.value)} placeholder={t.username} aria-label={t.username} autoComplete="username" maxLength={24} required />
                {creating ? <p className="-mt-1 text-xs text-muted">{t.usernameHint}</p> : null}
                <input className={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t.password} aria-label={t.password} autoComplete={creating ? "new-password" : "current-password"} minLength={creating ? 8 : 1} maxLength={200} required />
                {creating ? <p className="-mt-1 text-xs text-muted">{t.passwordHint}</p> : null}
              </>
            ) : (
              <>
                <p className="text-sm text-muted">{pending.step === "setup" ? t.setupBody : t.codeBody}</p>
                {pending.qr ? <img src={pending.qr} alt="QR" width={220} height={220} className="mx-auto rounded-lg" /> : null}
                {pending.secret ? (
                  <p className="text-center text-xs text-muted">
                    {t.secretKey}: <bdi dir="ltr" className="select-all break-all font-mono text-fg">{pending.secret}</bdi>
                  </p>
                ) : null}
                <input className={`${field} text-center tracking-widest`} dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t.code} aria-label={t.code} autoComplete="one-time-code" maxLength={20} required autoFocus />
              </>
            )}
            {error ? <p role="alert" className="text-sm text-accent">{error}</p> : null}
            <button type="submit" className={primary} disabled={busy}>{pending ? t.confirm : t.next}</button>
            <button
              type="button"
              className="text-sm text-muted hover:text-fg"
              onClick={() => {
                setPending(null);
                setError("");
                if (!pending) setCreating(!creating);
              }}
            >
              {pending ? t.back : creating ? t.haveAccount : t.noAccount}
            </button>
          </form>
        )}
      </div>
    </Shell>
  );
}
