<script setup lang="ts">
import phrases from '~/assets/japanese-conversation-600-grammar.json'
import wordSpacing from '~/assets/japanese-conversation-word-spacing.json'
import { createJapaneseSpeechMatcher } from '~/utils/japaneseSpeech'

const spacedJapanese: Record<number, string> = wordSpacing

const modes = [
  { id: 'vocab', label: 'Kosakata', icon: 'book' },
  { id: 'dialog', label: 'Dialog', icon: 'message' },
  { id: 'speaking', label: 'Speaking', icon: 'mic' },
] as const
const categoryLabels: Record<string, string> = {
  introduction: 'Perkenalan',
  responses: 'Tanggapan',
  closing: 'Penutup',
  hobbies: 'Hobi',
  food: 'Makanan',
  travel: 'Perjalanan',
  daily_activities: 'Aktivitas sehari-hari',
  language: 'Bahasa',
  work: 'Pekerjaan',
  plans: 'Rencana',
}
const categories = [...new Set(phrases.map(phrase => phrase.category))]
const grammarPatterns = [...new Set(phrases.map(phrase => phrase.grammar.pattern))].sort()
const phrasesById = new Map(phrases.map(phrase => [phrase.id, phrase]))
const dialogues = [
  { title: 'Kenalan dengan teman baru', lines: [1, 2, 7, 8, 11, 4] },
  { title: 'Hobi menonton film', lines: [31, 32, 302, 303] },
  { title: 'Makanan favorit', lines: [121, 125, 128, 129] },
  { title: 'Rencana makan bersama', lines: [515, 512] },
  { title: 'Basa-basi tentang pekerjaan', lines: [450, 451, 13] },
  { title: 'Pamit setelah bertemu', lines: [30, 26, 25, 28] },
].map(({ title, lines }) => ({
  title,
  lines: lines.map(id => phrasesById.get(id)!),
}))

const mode = ref<typeof modes[number]['id']>('vocab')
const vocabularyView = ref<'cards' | 'brainstorming'>('cards')
const isBrainstorming = computed(() => mode.value === 'vocab' && vocabularyView.value === 'brainstorming')
const category = ref('')
const query = ref('')
const grammarPattern = ref('')
const showRomanization = ref(true)
const showGrammar = ref(true)
const pageSize = 12
const page = ref(1)
const dialogueIndex = ref(0)
const visibleLines = ref(1)
const speakingIndex = ref(0)
const speakingComplete = ref(false)
const audioMessage = ref('')
const canSpeak = ref(false)
let currentUtterance: SpeechSynthesisUtterance | undefined
const {
  supported: canRecognize, state: recognitionState, feedback: speakingFeedback,
  passedId, start: recognize, reset: resetSpeaking,
} = useSpeakingPractice()

const filteredPhrases = computed(() => phrases.filter(phrase => !category.value || phrase.category === category.value))
const searchResults = computed(() => {
  const search = query.value.trim().normalize('NFKC').toLowerCase()
  const japaneseSearch = search.replace(/\s+/g, '')
  return filteredPhrases.value.filter(({ japanese, romaji, meaning }) =>
    japanese.normalize('NFKC').toLowerCase().includes(japaneseSearch) ||
    [romaji, meaning].some(text => text.normalize('NFKC').toLowerCase().includes(search)))
})
const pageCount = computed(() => Math.ceil(searchResults.value.length / pageSize))
const visiblePhrases = computed(() => searchResults.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const brainstormingPhrases = computed(() => searchResults.value.filter(phrase =>
  !grammarPattern.value || phrase.grammar.pattern === grammarPattern.value))
const brainstormingGroups = computed(() => categories.map(key => ({
  key,
  phrases: brainstormingPhrases.value.filter(phrase => phrase.category === key),
})).filter(group => group.phrases.length))
const dialogue = computed(() => dialogues[dialogueIndex.value]!)
const speakingPhrase = computed(() => filteredPhrases.value[speakingIndex.value])
const listeningStatus = {
  starting: 'Menyiapkan mikrofon…',
  listening: 'Mendengarkan… ucapkan seluruh kalimat.',
  checking: 'Memeriksa ucapan…',
}

function startSpeaking() {
  const phrase = speakingPhrase.value
  if (!phrase || speakingComplete.value || recognitionState.value !== 'idle' || passedId.value === phrase.id) return
  stopSpeech()
  recognize(phrase.id, createJapaneseSpeechMatcher(phrase.japanese, phrase.romaji, spacedJapanese[phrase.id]))
}

function restartSpeaking() {
  resetSpeaking()
  speakingIndex.value = 0
  speakingComplete.value = false
}

function stopSpeech() {
  const wasSpeaking = Boolean(currentUtterance)
  currentUtterance = undefined
  if (wasSpeaking) window.speechSynthesis.cancel()
  audioMessage.value = ''
}

function speak(japanese: string) {
  if (!canSpeak.value) return
  stopSpeech()
  const synthesis = window.speechSynthesis
  const voices = synthesis.getVoices()
  const voice = voices.find(voice => voice.lang.toLowerCase().startsWith('ja'))
  if (voices.length && !voice) {
    audioMessage.value = 'Suara bahasa Jepang belum tersedia di perangkat ini.'
    return
  }
  const utterance = new SpeechSynthesisUtterance(japanese)
  utterance.lang = 'ja-JP'
  utterance.rate = 0.85
  if (voice) utterance.voice = voice
  utterance.onerror = () => {
    if (currentUtterance !== utterance) return
    currentUtterance = undefined
    audioMessage.value = 'Contoh suara belum bisa diputar. Coba lagi atau periksa suara bahasa Jepang di perangkatmu.'
  }
  utterance.onend = () => {
    if (currentUtterance === utterance) currentUtterance = undefined
  }
  currentUtterance = utterance
  synthesis.speak(utterance)
}

onMounted(() => {
  canSpeak.value = typeof SpeechSynthesisUtterance !== 'undefined' && Boolean(window.speechSynthesis)
  if (canSpeak.value) window.speechSynthesis.getVoices()
})
onBeforeUnmount(stopSpeech)
watch([query, category], () => { page.value = 1 })
watch(category, restartSpeaking)
watch(dialogueIndex, () => {
  visibleLines.value = 1
  stopSpeech()
})
watch([mode, speakingPhrase], () => {
  stopSpeech()
  resetSpeaking()
})
watch([mode, speakingPhrase, passedId], ([currentMode, phrase, accepted], _, onCleanup) => {
  if (currentMode !== 'speaking' || !phrase || accepted !== phrase.id) return
  const timer = setTimeout(() => {
    if (mode.value !== 'speaking' || speakingPhrase.value?.id !== phrase.id || passedId.value !== phrase.id) return
    resetSpeaking()
    if (speakingIndex.value + 1 === filteredPhrases.value.length) {
      speakingComplete.value = true
    } else {
      speakingIndex.value++
    }
  }, 1300)
  onCleanup(() => clearTimeout(timer))
})
</script>

<template>
  <div class="conversation" :class="{ 'brainstorming-view': isBrainstorming }">
    <header class="conversation-hero">
      <div>
        <span v-if="!isBrainstorming" class="hero-label">Bahasa Jepang</span>
        <h1>Latihan percakapan</h1>
        <p v-if="!isBrainstorming">Jelajahi {{ phrases.length }} ungkapan sehari-hari, coba dialog pendek, lalu latih cara mengucapkannya.</p>
      </div>
      <span v-if="!isBrainstorming" class="hero-glyph" aria-hidden="true">会話</span>
    </header>

    <div class="conversation-controls">
      <div class="tabs mode-tabs" role="group" aria-label="Mode latihan">
        <button v-for="choice in modes" :key="choice.id" type="button" :class="{ selected: mode === choice.id }"
          :aria-pressed="mode === choice.id" @click="mode = choice.id">
          <AppIcon :name="choice.icon" :size="18" />{{ choice.label }}
        </button>
      </div>
      <div v-if="mode === 'vocab'" class="tabs mode-tabs" role="group" aria-label="Tampilan kosakata">
        <button type="button" :class="{ selected: !isBrainstorming }" :aria-pressed="!isBrainstorming"
          @click="vocabularyView = 'cards'">Kartu</button>
        <button type="button" :class="{ selected: isBrainstorming }" :aria-pressed="isBrainstorming"
          @click="vocabularyView = 'brainstorming'">Brainstorming</button>
      </div>
    </div>

    <div class="filters" :class="{ 'brainstorming-filters': isBrainstorming }">
      <div v-if="mode !== 'dialog'" class="field">
        <label for="phrase-category">Topik</label>
        <select id="phrase-category" v-model="category">
          <option value="">Semua topik</option>
          <option v-for="key in categories" :key="key" :value="key">{{ categoryLabels[key] || key }}</option>
        </select>
      </div>
      <div v-else class="field">
        <label for="dialogue-topic">Skenario</label>
        <select id="dialogue-topic" v-model="dialogueIndex">
          <option v-for="(scene, index) in dialogues" :key="scene.title" :value="index">{{ scene.title }}</option>
        </select>
      </div>
      <div v-if="mode === 'vocab'" class="field search-field">
        <label for="phrase-search">Cari ungkapan</label>
        <input id="phrase-search" v-model="query" type="search" placeholder="Tulisan Jepang, romaji, atau arti">
      </div>
      <div v-if="isBrainstorming" class="field">
        <label for="phrase-pattern">Pola grammar</label>
        <select id="phrase-pattern" v-model="grammarPattern">
          <option value="">Semua pola</option>
          <option v-for="pattern in grammarPatterns" :key="pattern" :value="pattern">{{ pattern }}</option>
        </select>
      </div>
      <label class="check-label"><input v-model="showRomanization" type="checkbox"> Tampilkan romaji</label>
      <label class="check-label"><input v-model="showGrammar" type="checkbox"> Warnai struktur kalimat</label>
    </div>

    <p v-if="audioMessage" class="audio-message" role="status">{{ audioMessage }}</p>

    <section v-if="isBrainstorming" aria-labelledby="brainstorming-title">
      <div class="list-summary">
        <h2 id="brainstorming-title">Bandingkan kalimat</h2>
        <p class="muted" role="status">{{ brainstormingPhrases.length }} ungkapan</p>
      </div>
      <div v-if="brainstormingGroups.length" class="brainstorming-groups">
        <section v-for="group in brainstormingGroups" :key="group.key" class="panel brainstorming-group"
          :aria-labelledby="`brainstorming-${group.key}`">
          <header>
            <h3 :id="`brainstorming-${group.key}`">{{ categoryLabels[group.key] || group.key }}</h3>
            <span class="muted">{{ group.phrases.length }} ungkapan</span>
          </header>
          <ul>
            <li v-for="phrase in group.phrases" :key="phrase.id" class="brainstorming-row">
              <JapaneseGrammarPhrase :phrase="phrase" :highlight="showGrammar" :show-romaji="showRomanization" compact />
              <button v-if="canSpeak" type="button" class="sound-button" :aria-label="`Dengarkan ${phrase.romaji}`" @click="speak(phrase.japanese)">
                <AppIcon name="volume" :size="18" />
              </button>
            </li>
          </ul>
        </section>
      </div>
      <p v-else class="panel">Tidak ada ungkapan yang cocok dengan pencarianmu.</p>
    </section>

    <section v-else-if="mode === 'vocab'" aria-label="Daftar ungkapan">
      <div class="list-summary">
        <h2>Daftar ungkapan</h2>
        <p class="muted" role="status">{{ searchResults.length }} ungkapan<span v-if="pageCount > 1"> · Halaman {{ page }} dari {{ pageCount }}</span></p>
      </div>
      <ul v-if="visiblePhrases.length" class="phrase-grid">
        <li v-for="phrase in visiblePhrases" :key="phrase.id" class="panel phrase-card">
          <div class="phrase-top">
            <span class="topic-label">{{ categoryLabels[phrase.category] || phrase.category }}</span>
            <button v-if="canSpeak" type="button" class="sound-button" :aria-label="`Dengarkan ${phrase.romaji}`" @click="speak(phrase.japanese)">
              <AppIcon name="volume" :size="19" />
            </button>
          </div>
          <JapaneseGrammarPhrase :phrase="phrase" :highlight="showGrammar" :show-romaji="showRomanization" />
        </li>
      </ul>
      <p v-else class="panel">Tidak ada ungkapan yang cocok dengan pencarianmu.</p>
      <nav v-if="pageCount > 1" class="button-row pagination" aria-label="Halaman daftar ungkapan">
        <button type="button" class="button secondary" :disabled="page === 1" @click="page--">Sebelumnya</button>
        <button type="button" class="button secondary" :disabled="page === pageCount" @click="page++">Berikutnya</button>
      </nav>
    </section>

    <section v-else-if="mode === 'dialog'" class="panel practice-panel" aria-labelledby="dialogue-title">
      <header>
        <h2 id="dialogue-title">{{ dialogue.title }}</h2>
        <p class="muted">Saat giliranmu tiba, coba jawab dalam bahasa Jepang, lalu buka contoh jawaban.</p>
      </header>
      <ol class="dialogue-lines" aria-live="polite">
        <li v-for="(line, index) in dialogue.lines.slice(0, visibleLines)" :key="line.id" :class="{ 'user-line': index % 2 === 1 }">
          <div class="phrase-top">
            <span class="topic-label">{{ index % 2 === 0 ? 'Lawan bicara' : 'Contoh jawabanmu' }}</span>
            <button v-if="canSpeak" type="button" class="sound-button" :aria-label="`Dengarkan ${line.romaji}`" @click="speak(line.japanese)">
              <AppIcon name="volume" :size="19" />
            </button>
          </div>
          <JapaneseGrammarPhrase :phrase="line" :highlight="showGrammar" :show-romaji="showRomanization" />
        </li>
      </ol>
      <div class="button-row">
        <button v-if="visibleLines < dialogue.lines.length" type="button" class="button" @click="visibleLines++">
          {{ visibleLines % 2 === 1 ? 'Lihat contoh jawaban' : 'Lanjutkan dialog' }}
        </button>
        <button v-else type="button" class="button secondary" @click="visibleLines = 1; stopSpeech()">
          <AppIcon name="repeat" :size="18" /> Ulangi dialog
        </button>
      </div>
    </section>

    <section v-else-if="speakingPhrase" class="panel practice-panel" aria-labelledby="speaking-title">
      <header>
        <h2 id="speaking-title">Ucapkan kalimatnya</h2>
        <p class="muted">Baca kalimat Jepang dengan suara keras. Saat ucapanmu cocok, latihan otomatis lanjut.</p>
      </header>
      <progress class="speaking-progress" aria-label="Progres speaking" :max="filteredPhrases.length"
        :value="speakingComplete || passedId === speakingPhrase.id ? speakingIndex + 1 : speakingIndex" />
      <div v-if="speakingComplete" class="speaking-complete">
        <p role="status"><strong>Latihan selesai!</strong> Kamu berhasil mengucapkan {{ filteredPhrases.length }} ungkapan.</p>
        <button type="button" class="button secondary" @click="restartSpeaking">
          <AppIcon name="repeat" :size="18" /> Ulangi latihan
        </button>
      </div>
      <template v-else>
        <div class="speaking-prompt" aria-live="polite">
          <span class="topic-label">{{ speakingIndex + 1 }} dari {{ filteredPhrases.length }} ungkapan</span>
          <JapaneseGrammarPhrase :key="speakingPhrase.id" :phrase="speakingPhrase" :highlight="showGrammar" :show-romaji="showRomanization" />
        </div>
        <div class="button-row">
          <button v-if="canSpeak" type="button" class="button secondary" :disabled="recognitionState !== 'idle' || passedId === speakingPhrase.id" @click="speak(speakingPhrase.japanese)">
            <AppIcon name="volume" :size="19" /> Dengarkan contoh
          </button>
          <button v-if="canRecognize" type="button" class="button" :disabled="recognitionState !== 'idle' || passedId === speakingPhrase.id" @click="startSpeaking">
            <AppIcon name="mic" :size="19" /> {{ speakingFeedback && passedId !== speakingPhrase.id ? 'Coba lagi' : 'Mulai bicara' }}
          </button>
          <button v-if="recognitionState !== 'idle' && !speakingFeedback" type="button" class="button secondary" @click="resetSpeaking">Batalkan</button>
        </div>
        <ClientOnly>
          <p v-if="!canRecognize" class="audio-message">Pengenalan suara tidak tersedia di browser ini. Buka latihan di browser yang mendukung pengenalan suara.</p>
        </ClientOnly>
        <div v-if="speakingFeedback" class="speaking-feedback" :class="speakingFeedback.kind" role="status">
          <p><AppIcon v-if="speakingFeedback.kind === 'correct'" name="check" :size="19" />{{ speakingFeedback.message }}</p>
          <p v-if="speakingFeedback.transcript">Terdengar <strong lang="ja">{{ speakingFeedback.transcript }}</strong></p>
        </div>
        <p v-else-if="recognitionState !== 'idle'" class="muted" role="status">{{ listeningStatus[recognitionState] }}</p>
      </template>
    </section>
  </div>
</template>

<style scoped>
.conversation { display: grid; gap: 1.25rem; }
.conversation-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: clamp(1.2rem, 4vw, 2.4rem);
  border-radius: 1.2rem;
  background: linear-gradient(115deg, #302057, #544390 70%, #504580);
  color: #fff;
}
.conversation-hero h1 { margin-block: .35rem .65rem; color: inherit; }
.conversation-hero p { max-width: 34rem; color: #eee7ff; }
.brainstorming-view { gap: .9rem; }
.brainstorming-view .conversation-hero { padding: .85rem 1.2rem; }
.brainstorming-view .conversation-hero h1 { margin: 0; }
.hero-label, .topic-label { font-size: .875rem; font-weight: 750; }
.hero-label { color: #e4d5ff; }
.hero-glyph {
  flex: none;
  padding: .6rem 1.15rem;
  border: 1px solid #ffffff38;
  border-radius: 1.5rem 1.5rem 1.5rem .45rem;
  background: #ffffff15;
  color: #eee5ff;
  font-size: clamp(2rem, 6vw, 4rem);
  font-weight: 750;
}
.mode-tabs { margin: 0; }
.mode-tabs button { display: inline-flex; align-items: center; gap: .55rem; min-height: 44px; font-size: .95rem; }
.conversation-controls { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .6rem 1rem; }
.filters { display: flex; flex-wrap: wrap; align-items: end; gap: .75rem 1rem; }
.filters .search-field { flex: 1 1 15rem; }
.filters :is(label, select, input) { font-size: .95rem; }
.filters .check-label { min-height: 44px; }
.list-summary { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: .5rem; margin-bottom: .85rem; }
.list-summary p, .practice-panel .muted { font-size: .9rem; }
.phrase-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: .95rem; }
.phrase-card { display: grid; align-content: start; gap: .35rem; }
.brainstorming-groups { display: grid; gap: 1rem; }
.brainstorming-group { padding: 0; }
.brainstorming-group header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: .2rem .75rem;
  padding: .8rem 1rem;
  background: var(--surface-soft);
  border-radius: inherit;
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
}
.brainstorming-group header .muted { font-size: .875rem; }
.brainstorming-row {
  display: flex;
  align-items: flex-start;
  gap: .75rem;
  padding: .55rem 1rem;
  border-top: 1px solid var(--line);
}
.brainstorming-row > .grammar-phrase { flex: 1; min-width: 0; }
.brainstorming-row .sound-button { background: transparent; }
.brainstorming-row .sound-button:hover { background: var(--surface-hover); }
.phrase-top { display: flex; align-items: center; justify-content: space-between; gap: .75rem; min-height: 44px; }
.topic-label { color: var(--muted); }
.sound-button { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: .75rem; background: var(--surface-soft); color: var(--ink); border: 1px solid var(--line); }
.sound-button:hover { background: var(--surface-hover); }
.pagination { margin-top: 1rem; }
.button:disabled { opacity: .5; cursor: default; transform: none; }
.practice-panel { display: grid; gap: 1rem; }
.practice-panel header p { margin-top: .4rem; }
.dialogue-lines { display: grid; gap: .75rem; }
.dialogue-lines li, .speaking-prompt { display: grid; gap: .35rem; padding: 1rem; border-radius: 1rem; background: var(--surface-soft); border: 1px solid var(--line); }
.dialogue-lines li { width: min(100%, 34rem); border-bottom-left-radius: .3rem; }
.dialogue-lines .user-line { justify-self: end; border-radius: 1rem 1rem .3rem 1rem; border-color: var(--accent); }
.speaking-prompt { --japanese-phrase-size: clamp(1.5rem, 4vw, 2.25rem); }
.speaking-progress { width: 100%; height: .65rem; accent-color: var(--accent); }
.speaking-feedback, .speaking-complete { display: grid; gap: .55rem; }
.speaking-feedback { padding: .75rem 1rem; border: 1px solid var(--line); border-radius: .75rem; background: var(--surface-soft); }
.speaking-feedback p:first-child { display: flex; align-items: center; gap: .5rem; font-weight: 700; }
.speaking-feedback.correct { color: var(--green); border-color: var(--green); }
.speaking-complete { justify-items: start; }
.audio-message { background: var(--surface-soft); padding: .75rem 1rem; border-radius: .75rem; border: 1px solid var(--line); }
@media (min-width: 1100px) {
  .brainstorming-group > ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .brainstorming-row:nth-child(even) { border-inline-start: 1px solid var(--line); }
}
@media (max-width: 680px) {
  .conversation { padding-bottom: 1rem; }
}
@media (max-width: 480px) {
  .hero-glyph { display: none; }
  .filters .field { width: 100%; }
  .brainstorming-filters .field { flex: 1 1 10rem; min-width: 0; }
  .mode-tabs button { padding-inline: .6rem; gap: .35rem; }
}
</style>
