/* The texts of the feedback board and of the feedback form, once per language. */
import type { Localized } from "@/i18n/locale";
import type { FeedbackReportReason } from "@/lib/feedback-moderation";

interface FeedbackWords {
  title: string;
  line: string;
  refresh: string;
  retry: string;
  upToDate: string;
  refreshFailed: string;
  opening: string;
  emptyTitle: string;
  emptyLine: string;
  posts: string;
  anonymous: string;
  reviewed: string;
  site: string;
  game: string;
  voteGroup: string;
  up: (votes: number) => string;
  down: (votes: number) => string;
  yourVote: string;
  voteSaved: string;
  voteRemoved: string;
  voteFailed: string;
  voteOften: string;
  yours: string;
  pages: string;
  newest: string;
  older: string;
  note: string;
  unblock: string;
  unblockFailed: string;
  unblocked: string;
  blockedRest: string;
  blocked: string;
  // moderation
  report: string;
  reportLabel: string;
  reason: string;
  reasons: Record<FeedbackReportReason, string>;
  send: string;
  sending: string;
  received: string;
  reportFailed: string;
  hideAsk: string;
  confirmBlock: string;
  blocking: string;
  block: string;
  blockFailed: string;
  cancel: string;
  // form
  give: string;
  askResult: string;
  askSite: string;
  boardTitle: string;
  resultTitle: string;
  siteTitle: string;
  invite: string;
  close: string;
  thanks: string;
  thanksLine: string;
  another: string;
  back: string;
  listening: string;
  listeningLine: string;
  about: string;
  thisGame: string;
  wholeSite: string;
  what: string;
  placeholder: string;
  hint: string;
  blank: string;
  sendFeedback: string;
  sendingFeedback: string;
  /** What a reply that failed says in this language, by its code; English keeps the server's own sentence. */
  failed: Record<"invalid" | "rate_limited" | "unavailable", string> | null;
  saveFailed: string;
}

export const FEEDBACK_WORDS: Localized<FeedbackWords> = {
  en: {
    title: "Community feedback", line: "Newest first · updates automatically", refresh: "Refresh", retry: "Try again", upToDate: "Feedback is up to date.",
    refreshFailed: "Could not refresh feedback. Your last view is still here. Try again.", opening: "Opening public feedback…",
    emptyTitle: "Be the first to share an idea.", emptyLine: "What would make your next game better? Share it above. Your idea will appear here anonymously.",
    posts: "Public feedback", anonymous: "Anonymous", reviewed: "Earlier feedback · anonymous summary", site: "Countrivo", game: "Game",
    voteGroup: "Vote on this idea", up: votes => `Upvote, ${votes} votes`, down: votes => `Downvote, ${votes} votes`, yourVote: "Your vote · tap again to undo",
    voteSaved: "Vote saved.", voteRemoved: "Vote removed.", voteFailed: "Could not save your vote. Try again.", voteOften: "You’ve voted often. Please wait before voting again.",
    yours: "Your post", pages: "Feedback pages", newest: "Back to newest", older: "Older feedback",
    note: "Ideas are public and anonymous. One vote per browser on each idea; you can change or remove it. Report harmful posts or block an author. For private concerns, email",
    unblock: "Unblock all authors", unblockFailed: "Could not unblock authors. Try again.", unblocked: "All authors unblocked on this device.",
    blockedRest: "Author blocked. Refresh to open the remaining feedback.", blocked: "Author blocked on this device.",
    report: "Report or block", reportLabel: "Report or block this feedback", reason: "Reason for reporting",
    reasons: { "Harassment or bullying": "Harassment or bullying", "Hate or discrimination": "Hate or discrimination", "Sexual or graphic content": "Sexual or graphic content", "Personal information": "Personal information", "Spam or advertising": "Spam or advertising", "Other concern": "Other concern" },
    send: "Send report", sending: "Sending…", received: "Report received. We’ll review it. You can also block this author.", reportFailed: "Could not send this report. Try again.",
    hideAsk: "Hide this author’s feedback and leaderboard entries on this device?", confirmBlock: "Confirm block author", blocking: "Blocking…", block: "Block author", blockFailed: "Could not block this author. Try again.", cancel: "Cancel",
    give: "Give feedback", askResult: "How was this game?", askSite: "Ideas for Countrivo?", boardTitle: "Make Countrivo better.", resultTitle: "How was this game?", siteTitle: "Help shape Countrivo",
    invite: "Share an idea anonymously. Vote on what matters to you.", close: "Close feedback",
    thanks: "That’s in. Thank you.", thanksLine: "Your idea is now on the board below. Everyone can read it and vote.", another: "Write another", back: "Back to games",
    listening: "We’re listening.", listeningLine: "Share an idea. Vote on others.", about: "About", thisGame: "This game", wholeSite: "Whole site",
    what: "What should we improve?", placeholder: "I liked… / It would be better if…", hint: "Public and anonymous. Leave out personal information. 5–1,500 characters.", blank: "Leave this blank",
    sendFeedback: "Send feedback", sendingFeedback: "Sending your feedback…", failed: null, saveFailed: "Could not save your feedback. Your text is still here. Try again.",
  },
  de: {
    title: "Feedback der Community", line: "Neueste zuerst · aktualisiert sich von selbst", refresh: "Neu laden", retry: "Noch einmal versuchen", upToDate: "Das Feedback ist aktuell.",
    refreshFailed: "Das Feedback ließ sich nicht neu laden. Der letzte Stand ist noch da. Versuch es noch einmal.", opening: "Feedback wird geöffnet…",
    emptyTitle: "Schreib die erste Idee.", emptyLine: "Was würde dein nächstes Spiel besser machen? Schreib es auf. Deine Idee erscheint hier anonym.",
    posts: "Öffentliches Feedback", anonymous: "Anonym", reviewed: "Früheres Feedback · anonym zusammengefasst", site: "Countrivo", game: "Spiel",
    voteGroup: "Über diese Idee abstimmen", up: votes => `Dafür, ${votes} Stimmen`, down: votes => `Dagegen, ${votes} Stimmen`, yourVote: "Deine Stimme · noch einmal tippen nimmt sie zurück",
    voteSaved: "Stimme gespeichert.", voteRemoved: "Stimme zurückgenommen.", voteFailed: "Die Stimme ließ sich nicht speichern. Versuch es noch einmal.", voteOften: "Du hast oft abgestimmt. Warte bitte einen Moment.",
    yours: "Dein Beitrag", pages: "Seiten", newest: "Zurück zu den neuesten", older: "Älteres Feedback",
    note: "Ideen sind öffentlich und anonym. Pro Browser eine Stimme je Idee; du kannst sie ändern oder zurücknehmen. Melde verletzende Beiträge oder blende jemanden aus. Für Vertrauliches schreib an",
    unblock: "Alle wieder einblenden", unblockFailed: "Das hat nicht geklappt. Versuch es noch einmal.", unblocked: "Auf diesem Gerät ist niemand mehr ausgeblendet.",
    blockedRest: "Ausgeblendet. Lade neu, um das übrige Feedback zu sehen.", blocked: "Auf diesem Gerät ausgeblendet.",
    report: "Melden oder ausblenden", reportLabel: "Diesen Beitrag melden oder ausblenden", reason: "Grund der Meldung",
    reasons: { "Harassment or bullying": "Belästigung oder Mobbing", "Hate or discrimination": "Hass oder Diskriminierung", "Sexual or graphic content": "Sexuelle oder drastische Inhalte", "Personal information": "Persönliche Daten", "Spam or advertising": "Spam oder Werbung", "Other concern": "Etwas anderes" },
    send: "Meldung senden", sending: "Wird gesendet…", received: "Die Meldung ist angekommen, wir sehen sie uns an. Du kannst die Person auch ausblenden.", reportFailed: "Die Meldung ging nicht raus. Versuch es noch einmal.",
    hideAsk: "Beiträge und Bestenlisten-Einträge dieser Person auf diesem Gerät ausblenden?", confirmBlock: "Ja, ausblenden", blocking: "Wird ausgeblendet…", block: "Ausblenden", blockFailed: "Das Ausblenden hat nicht geklappt. Versuch es noch einmal.", cancel: "Abbrechen",
    give: "Feedback geben", askResult: "Wie war dieses Spiel?", askSite: "Ideen für Countrivo?", boardTitle: "Mach Countrivo besser.", resultTitle: "Wie war dieses Spiel?", siteTitle: "Gestalte Countrivo mit",
    invite: "Teil eine Idee, anonym. Stimm für das ab, was dir wichtig ist.", close: "Feedback schließen",
    thanks: "Ist angekommen. Danke.", thanksLine: "Deine Idee steht jetzt unten in der Liste. Alle können sie lesen und abstimmen.", another: "Noch eine schreiben", back: "Zurück zu den Spielen",
    listening: "Wir hören zu.", listeningLine: "Teil eine Idee. Stimm über andere ab.", about: "Worum geht es", thisGame: "Dieses Spiel", wholeSite: "Die ganze Seite",
    what: "Was sollen wir besser machen?", placeholder: "Mir gefällt… / Besser wäre, wenn…", hint: "Öffentlich und anonym. Lass Persönliches weg. 5 bis 1.500 Zeichen.", blank: "Bitte leer lassen",
    sendFeedback: "Feedback senden", sendingFeedback: "Dein Feedback wird gesendet…",
    failed: { invalid: "Das können wir so nicht veröffentlichen. Prüf Länge und Wortwahl; dein Text ist noch da.", rate_limited: "Du hast gerade erst Feedback geschickt. Versuch es später wieder; dein Text ist noch da.", unavailable: "Das Feedback ließ sich nicht speichern. Dein Text ist noch da. Versuch es noch einmal." },
    saveFailed: "Das Feedback ließ sich nicht speichern. Dein Text ist noch da. Versuch es noch einmal.",
  },
};
