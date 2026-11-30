interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start(): void
  abort(): void
  onstart: (() => void) | null
  onspeechend: (() => void) | null
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
}

type RecognitionConstructor = new () => Recognition
type Feedback = { kind: 'correct' | 'retry' | 'error', message: string, transcript?: string }

const microphoneErrors: Partial<Record<SpeechRecognitionErrorCode, string>> = {
  'not-allowed': 'Akses mikrofon ditolak. Izinkan mikrofon di pengaturan browser, lalu coba lagi.',
  'service-not-allowed': 'Layanan pengenalan suara tidak dapat digunakan di browser ini.',
  'audio-capture': 'Mikrofon tidak dapat digunakan. Periksa perangkat dan coba lagi.',
  'no-speech': 'Belum ada suara yang terdengar. Coba ucapkan kalimatnya lagi.',
  'network': 'Layanan pengenalan suara tidak dapat dihubungi. Periksa koneksi dan coba lagi.',
  'language-not-supported': 'Layanan pengenalan suara di browser ini belum mendukung bahasa Jepang.',
}
const noSpeech: Feedback = { kind: 'retry', message: microphoneErrors['no-speech']! }

export function useSpeakingPractice() {
  const supported = ref(false)
  const state = ref<'idle' | 'starting' | 'listening' | 'checking'>('idle')
  const feedback = ref<Feedback>()
  const passedId = ref<number>()
  let SpeechRecognition: RecognitionConstructor | undefined
  let active: Recognition | undefined
  let timeout: ReturnType<typeof setTimeout> | undefined

  onMounted(() => {
    const browser = window as Window & {
      SpeechRecognition?: RecognitionConstructor
      webkitSpeechRecognition?: RecognitionConstructor
    }
    SpeechRecognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
    supported.value = Boolean(SpeechRecognition)
  })

  function release() {
    clearTimeout(timeout)
    const recognition = active
    active = undefined
    state.value = 'idle'
    return recognition
  }

  function reset() {
    release()?.abort()
    feedback.value = undefined
    passedId.value = undefined
  }

  function start(phraseId: number, matches: (transcript: string) => boolean) {
    if (!SpeechRecognition || active || passedId.value === phraseId) return
    feedback.value = undefined
    passedId.value = undefined
    state.value = 'starting'

    try {
      const recognition = new SpeechRecognition()
      active = recognition
      recognition.lang = 'ja-JP'
      recognition.continuous = false
      recognition.interimResults = false
      recognition.maxAlternatives = 3
      recognition.onstart = () => {
        if (active === recognition) state.value = 'listening'
      }
      recognition.onspeechend = () => {
        if (active === recognition) state.value = 'checking'
      }
      recognition.onresult = (event) => {
        if (active !== recognition || feedback.value) return
        const result = event.results[event.resultIndex]
        if (!result?.isFinal) return
        const alternatives = Array.from(result, alternative => alternative.transcript.trim()).filter(Boolean)
        const match = alternatives.find(matches)
        if (match) {
          passedId.value = phraseId
          feedback.value = { kind: 'correct', message: 'Bagus! Ucapanmu cocok dengan kalimatnya.', transcript: match }
        } else {
          feedback.value = alternatives[0]
            ? { kind: 'retry', message: 'Belum cocok. Ucapkan lagi seluruh kalimatnya.', transcript: alternatives[0] }
            : noSpeech
        }
      }
      recognition.onerror = ({ error }) => {
        if (active !== recognition || feedback.value) return
        release()
        feedback.value = error === 'no-speech' ? noSpeech : {
          kind: 'error',
          message: microphoneErrors[error] ?? 'Pengenalan suara gagal. Coba lagi.',
        }
      }
      recognition.onend = () => {
        if (active !== recognition) return
        release()
        feedback.value ??= noSpeech
      }
      timeout = setTimeout(() => {
        if (active !== recognition) return
        release()?.abort()
        feedback.value ??= { kind: 'retry', message: 'Waktu mendengarkan habis. Coba lagi.' }
      }, 30_000)
      recognition.start()
    } catch {
      release()
      feedback.value = { kind: 'error', message: 'Mikrofon belum bisa dimulai. Periksa izin dan coba lagi.' }
    }
  }

  onBeforeUnmount(reset)

  return { supported, state, feedback, passedId, start, reset }
}
