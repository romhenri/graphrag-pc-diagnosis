export type Reconhecedor = {
  lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void;
  onerror: (e: { error: string }) => void;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void;
};
type ComReconhecedor = { SpeechRecognition?: new () => Reconhecedor; webkitSpeechRecognition?: new () => Reconhecedor };
export const Reconhecedor = () => (window as unknown as ComReconhecedor).SpeechRecognition ?? (window as unknown as ComReconhecedor).webkitSpeechRecognition;
