// R5: voice and buzzer cues for store managers (Web Speech API, te-IN / hi-IN / en-IN).
const LOCALES = { en: "en-IN", te: "te-IN", hi: "hi-IN", ta: "ta-IN" };

export function speak(text, language = "en") {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return false;
  const locale = LOCALES[language] ?? "en-IN";
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = locale;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang === locale) ?? window.speechSynthesis.getVoices().find((v) => v.lang.startsWith(locale.slice(0, 2)));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return true;
}

export function buzz() {
  if (typeof window === "undefined") return;
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  const audio = new Context();
  [0, 0.25, 0.5].forEach((offset) => {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = "square";
    oscillator.frequency.value = 880;
    gain.gain.value = 0.15;
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(audio.currentTime + offset);
    oscillator.stop(audio.currentTime + offset + 0.15);
  });
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}

const ALERT_TEXT = {
  en: "Alert. New emerging issue needs your attention.",
  te: "హెచ్చరిక. కొత్త సమస్య మీ దృష్టికి అవసరం.",
  hi: "चेतावनी। एक नई समस्या पर आपका ध्यान चाहिए।",
  ta: "எச்சரிக்கை. புதிய சிக்கலுக்கு உங்கள் கவனம் தேவை.",
};

export function announceAlert(language = "en") {
  buzz();
  setTimeout(() => speak(ALERT_TEXT[language] ?? ALERT_TEXT.en, language), 800);
}
