export interface AnnouncerConfig {
  enabled: boolean;
  rate: number; // 0.7 - 1.3
  playChime: boolean;
}

const CONFIG_KEY = 'nct_announcer_config';

export function getAnnouncerConfig(): AnnouncerConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) return JSON.parse(raw) as AnnouncerConfig;
  } catch {
    // Bỏ qua
  }
  return { enabled: true, rate: 1.0, playChime: true };
}

export function saveAnnouncerConfig(cfg: AnnouncerConfig): void {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // Bỏ qua
  }
}

export async function playChime(): Promise<void> {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const playTone = (freq: number, startTime: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.25, startTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const now = ctx.currentTime;
    playTone(659.25, now, 0.28); // E5
    playTone(523.25, now + 0.25, 0.45); // C5

    await new Promise((resolve) => setTimeout(resolve, 700));
    await ctx.close().catch(() => undefined);
  } catch {
    // Bỏ qua nếu trình duyệt chặn autoplay
  }
}

export async function speakVietnamese(text: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const cfg = getAnnouncerConfig();
  if (!cfg.enabled) return false;

  if (cfg.playChime) {
    await playChime();
  }

  return new Promise((resolve) => {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'vi-VN';
      utter.rate = cfg.rate;

      const voices = window.speechSynthesis.getVoices();
      const viVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith('vi')
      );
      if (viVoice) {
        utter.voice = viVoice;
      }

      utter.onend = () => resolve(true);
      utter.onerror = () => resolve(false);
      window.speechSynthesis.speak(utter);
    } catch {
      resolve(false);
    }
  });
}

export function announceTest(): Promise<boolean> {
  return speakVietnamese(
    'Alo, một hai ba bốn. Hệ thống loa thông báo của Hội cầu lông Nguyễn Công Trứ đang hoạt động bình thường.'
  );
}

export function announceDrawResult(
  categoryName: string,
  detail: string
): Promise<boolean> {
  return speakVietnamese(
    `Ban tổ chức xin thông báo kết quả bốc thăm nội dung ${categoryName}. ${detail}`
  );
}

export function announceMatchCall(
  teamA: string,
  teamB: string,
  court?: number,
  time?: string
): Promise<boolean> {
  const courtText = court ? `tại sân số ${court}` : '';
  const timeText = time ? `lúc ${time}` : '';
  return speakVietnamese(
    `Xin mời các vận động viên chuẩn bị vào trận đấu ${courtText} ${timeText}: ${teamA}, gặp ${teamB}.`
  );
}

export function announceMatchResult(
  teamA: string,
  teamB: string,
  winnerName: string,
  scoreSummary: string
): Promise<boolean> {
  return speakVietnamese(
    `Kết quả trận đấu giữa ${teamA} và ${teamB}. Chiến thắng thuộc về ${winnerName} với tỉ số ${scoreSummary}.`
  );
}
