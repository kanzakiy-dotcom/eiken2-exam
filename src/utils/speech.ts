// ブラウザ標準の音声読み上げユーティリティ（ボタンを押した時だけ再生）

/** 現在の端末で音声読み上げが使えるか判定 */
export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** 再生中の音声を停止 */
export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // 一部端末での例外を吸収して画面操作を止めない
  }
}

/** 英語のテキストを読み上げる（en-US 音声を優先選択） */
export function speakEnglish(text: string, rate: number = 0.95): boolean {
  if (!isSpeechSupported()) return false;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const cleaned = text.replace(/\n+/g, ' ').replace(/\bA:\s*/g, '').replace(/\bB:\s*/g, '').trim();
    if (!cleaned) return false;

    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = 'en-US';
    utterance.rate = Math.max(0.7, Math.min(1.25, rate));

    const voices = synth.getVoices();
    const preferred =
      voices.find((v) => v.lang === 'en-US' && /natural|samantha|google us|aria/i.test(v.name)) ??
      voices.find((v) => v.lang === 'en-US') ??
      voices.find((v) => v.lang.startsWith('en'));

    if (preferred) {
      utterance.voice = preferred;
    }

    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
