import { rolePolicy } from "../../security/RolePolicy";
import { spokenNavigation } from "../../voice/commands";
import { useVoiceRecognition } from "../../voice/useVoiceRecognition";
import { useGovernor } from "../../layouts/GovernorLayout";
import { isString, useTabDraft } from "../../hooks/useTabDraft";

interface Props { onSubmit(prompt: string): void; loading: boolean; conversationId: string; }
export function BemaxPromptInput({ onSubmit, loading, conversationId }: Props) {
  const { actorId, role } = useGovernor();
  const { canConverse } = rolePolicy(role);
  const [prompt, setPrompt, storageFailed] = useTabDraft(`staff:${actorId}`, `bemax-prompt:${conversationId}`, "", isString);
  const voice = useVoiceRecognition((text) => {
    if (!loading && !prompt.trim() && spokenNavigation(text)) {
      onSubmit(text);
      return;
    }
    setPrompt((previous) => [previous.trim(), text].filter(Boolean).join(" ").slice(0, 20000));
  });
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = prompt.trim();
    if (!value || loading || voice.listening) return;
    onSubmit(value);
    setPrompt("");
  }
  return <form className="bemax-prompt" onSubmit={submit}>
    <label className="bemax-prompt__label" htmlFor="bemax-prompt-input">{canConverse ? "Ask BEEMAX" : "Workspace command"}</label>
    <div className="bemax-prompt__row">
      <input id="bemax-prompt-input" value={prompt} maxLength={20000} onChange={(event) => setPrompt(event.target.value)} placeholder={canConverse ? "Ask BEEMAX…" : "Show runtime"} disabled={loading || voice.listening} />
      <button type="submit" disabled={loading || voice.listening || !prompt.trim()}>{loading ? "Processing…" : canConverse ? "Send" : "Open"}</button>
      {voice.supported && <button type="button" className="bemax-prompt__voice" onClick={voice.listening ? voice.stop : voice.start} disabled={loading} aria-pressed={voice.listening}>{voice.listening ? "Stop listening" : "Speak"}</button>}
    </div>
    {!voice.supported && <p className="bemax-voice-note">Voice input is unavailable in this browser. Type a command instead.</p>}
    {voice.supported && <p className="bemax-voice-note">{voice.listening ? "Listening…" : `Say “open MAX-SPORTS”, “open MAX-GAMES”, ${canConverse ? "“open MAX-MEDIA”, " : ""}“show runtime” or “show topology” to navigate. Review other speech before sending. Voice is processed by your browser’s speech service.`}</p>}
    {voice.listening && voice.transcript && <p className="bemax-voice-transcript" aria-live="polite">{voice.transcript}</p>}
    {voice.error && <p className="bemax-voice-error" role="alert">{voice.error}</p>}
    {storageFailed && <p role="alert">Draft recovery is unavailable in this browser.</p>}
  </form>;
}
