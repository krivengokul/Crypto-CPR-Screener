import { useEffect, useState } from "react";
import { CalendarDays, Volume2, VolumeX, Webhook } from "lucide-react";
import {
  ALERT_MUTE_EVENT,
  isAlertMuted,
  setAlertMuted,
  unlockAlertAudio,
} from "@/lib/alertSound";
import {
  ALERT_WEBHOOK_CHANGED_EVENT,
  getAlertWebhookUrl,
  sendTestAlert,
  setAlertWebhookUrl,
} from "@/lib/alertWebhook";
import {
  isWeekend,
  readHideTradfiWeekend,
  writeHideTradfiWeekend,
} from "@/lib/weekendMarketFilter";

function Section({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-foreground">
        {icon}
        {title}
      </div>
      <p className="mb-3 text-xs leading-relaxed text-muted-foreground">{description}</p>
      {children}
    </section>
  );
}

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
        on
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
          : "border-border bg-background text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}

/** Full-page Settings module (replaces the old sidebar popup): Sound, Hook (Telegram), Week. */
export default function SettingsPage() {
  const [muted, setMutedState] = useState(() => isAlertMuted());
  const [savedUrl, setSavedUrl] = useState(() => getAlertWebhookUrl());
  const [draft, setDraft] = useState(() => getAlertWebhookUrl());
  const [test, setTest] = useState<{ busy: boolean; ok?: boolean; message?: string }>({ busy: false });
  const [hideWeekend, setHideWeekend] = useState(() => readHideTradfiWeekend());
  const weekendNow = isWeekend();

  useEffect(() => {
    const onMute = (e: Event) => {
      const m = (e as CustomEvent<{ muted: boolean }>).detail?.muted;
      if (typeof m === "boolean") setMutedState(m);
    };
    const onHook = () => {
      const url = getAlertWebhookUrl();
      setSavedUrl(url);
      setDraft(url);
    };
    window.addEventListener(ALERT_MUTE_EVENT, onMute);
    window.addEventListener(ALERT_WEBHOOK_CHANGED_EVENT, onHook);
    return () => {
      window.removeEventListener(ALERT_MUTE_EVENT, onMute);
      window.removeEventListener(ALERT_WEBHOOK_CHANGED_EVENT, onHook);
    };
  }, []);

  const dirty = draft.trim() !== savedUrl;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 p-4 md:p-6">
      <h1 className="text-lg font-semibold text-foreground">Settings</h1>

      <Section
        icon={muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        title="Sound"
        description="Play a sound when a symbol crosses its entry."
      >
        <Toggle
          on={!muted}
          label={muted ? "Sound · muted (click to enable)" : "Sound · on (click to mute)"}
          onClick={() => {
            unlockAlertAudio();
            setAlertMuted(!isAlertMuted());
          }}
        />
      </Section>

      <Section
        icon={<Webhook className="h-4 w-4" />}
        title="Hook (Telegram alerts)"
        description="Cloudflare Worker URL. Each entry-cross is POSTed here and the Worker forwards it to Telegram (the bot token stays in Cloudflare). This URL is saved in this browser only, so re-enter it after clearing browser data."
      >
        <input
          type="text"
          inputMode="url"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="https://telegram-alert.your-name.workers.dev"
          spellCheck={false}
          autoCapitalize="off"
          className="mb-2 w-full rounded-md border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!dirty}
            onClick={() => {
              setAlertWebhookUrl(draft);
              // setAlertWebhookUrl adds https:// when missing; re-read the normalised value.
              const next = getAlertWebhookUrl();
              setSavedUrl(next);
              setDraft(next);
            }}
            className="rounded-md border border-sky-500/45 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 disabled:opacity-40"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setAlertWebhookUrl("");
              setDraft("");
              setSavedUrl("");
              setTest({ busy: false });
            }}
            className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={test.busy || !draft.trim()}
            onClick={async () => {
              if (dirty) {
                setAlertWebhookUrl(draft);
                const next = getAlertWebhookUrl();
                setSavedUrl(next);
                setDraft(next);
              }
              setTest({ busy: true });
              const r = await sendTestAlert();
              setTest({ busy: false, ok: r.ok, message: r.message });
            }}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground disabled:opacity-40"
          >
            {test.busy ? "Sending…" : "Send test alert"}
          </button>
          <span
            className={`rounded-md border px-3 py-1.5 text-xs font-semibold uppercase tracking-wide ${
              savedUrl
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-border bg-background text-muted-foreground"
            }`}
          >
            {savedUrl ? "HOOK - ON" : "HOOK - OFF"}
          </span>
        </div>
        {test.message ? (
          <div className={`mt-2 text-xs leading-relaxed ${test.ok ? "text-emerald-400" : "text-red-400"}`}>
            {test.message}
          </div>
        ) : null}
      </Section>

      <Section
        icon={<CalendarDays className="h-4 w-4" />}
        title="Week (TRADFI · COMMOD)"
        description="On: TRADFI and COMMOD rows are shown on weekdays and hidden on Sat/Sun. Off: they are always hidden."
      >
        <Toggle
          on={hideWeekend}
          label={hideWeekend ? (weekendNow ? "Week · hide (weekend now)" : "Week · on") : "Week · off"}
          onClick={() => {
            const next = !hideWeekend;
            writeHideTradfiWeekend(next);
            setHideWeekend(next);
          }}
        />
      </Section>
    </div>
  );
}
