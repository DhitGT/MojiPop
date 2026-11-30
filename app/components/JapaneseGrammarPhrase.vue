<script setup lang="ts">
import spacing from '~/assets/japanese-conversation-word-spacing.json'

const spacedJapanese: Record<number, string> = spacing
const props = defineProps<{
  phrase: {
    id: number
    japanese: string
    romaji: string
    meaning: string
    grammar: {
      pattern: string
      segments: { text: string, role: string, label: string }[]
      note?: string
    }
  }
  highlight: boolean
  showRomaji: boolean
  compact?: boolean
}>()

const words = computed(() => {
  const { id, japanese, romaji, grammar } = props.phrase
  const japaneseWords = spacedJapanese[id]?.split(' ')
  const romajiWords = romaji.trim().split(/\s+/)
  if (!japaneseWords || japaneseWords.length !== romajiWords.length || japaneseWords.join('') !== japanese) return

  // Keep each word in its original grammar segment, including sentence punctuation.
  let wordIndex = 0
  const aligned: { japanese: string, romaji: string, role: string }[] = []
  for (const segment of grammar.segments) {
    let offset = 0
    while (offset < segment.text.length) {
      const word = japaneseWords[wordIndex]
      if (!word || !segment.text.startsWith(word, offset)) return
      aligned.push({ japanese: word, romaji: romajiWords[wordIndex]!, role: segment.role })
      offset += word.length
      wordIndex++
    }
  }
  if (wordIndex === japaneseWords.length) return aligned
})
</script>

<template>
  <div class="grammar-phrase" :class="{ compact }">
    <div class="phrase-reading">
      <p v-if="words" class="japanese reading-words" lang="ja">
        <span v-for="(word, index) in words" :key="index" class="reading-word">
          <component :is="showRomaji ? 'ruby' : 'span'">
            <span :class="{ 'grammar-segment': highlight }" :data-role="highlight ? word.role : undefined">{{ word.japanese }}</span>
            <rt v-if="showRomaji" class="romaji" lang="ja-Latn">{{ word.romaji }}</rt>
          </component>
        </span>
      </p>
      <template v-else>
        <p v-if="highlight" class="japanese" lang="ja"><span v-for="(segment, index) in phrase.grammar.segments" :key="index" class="grammar-segment" :data-role="segment.role">{{ segment.text }}</span></p>
        <p v-else class="japanese" lang="ja">{{ phrase.japanese }}</p>
        <p v-if="showRomaji" class="romaji">{{ phrase.romaji }}</p>
      </template>
    </div>
    <div class="phrase-translation">
      <p>{{ phrase.meaning }}</p>
      <details v-if="highlight" class="grammar-details">
        <summary>Pola {{ phrase.grammar.pattern }}</summary>
        <ul aria-label="Bagian kalimat">
          <li v-for="(segment, index) in phrase.grammar.segments" :key="index">
            <span class="grammar-segment segment-example" :data-role="segment.role" lang="ja">{{ segment.text }}</span>
            <span>{{ segment.role }} · {{ segment.label }}</span>
          </li>
        </ul>
        <p v-if="phrase.grammar.note" class="grammar-note">{{ phrase.grammar.note }}</p>
      </details>
    </div>
  </div>
</template>

<style scoped>
.grammar-phrase, .phrase-reading { display: grid; gap: .35rem; }
.japanese {
  font-family: 'Meiryo', 'Yu Gothic', 'Hiragino Sans', sans-serif;
  font-size: var(--japanese-phrase-size, clamp(1.3rem, 2.5vw, 1.65rem));
  font-weight: 700;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.romaji, .grammar-note { color: var(--muted); }
.reading-words { display: flex; flex-wrap: wrap; gap: .2em .32em; align-items: baseline; }
.reading-word ruby { ruby-position: under; }
.reading-word rt { font-size: .875rem; font-weight: 500; line-height: 1.3; }
.grammar-segment {
  color: var(--grammar-ink, var(--ink));
  background: var(--grammar-bg, var(--surface-soft));
  text-decoration: underline;
  text-decoration-thickness: .1em;
  text-underline-offset: .16em;
  text-decoration-color: var(--grammar-line, currentColor);
}
.grammar-segment[data-role="T"] { --grammar-ink: #164478; --grammar-bg: #e2efff; --grammar-line: #4883c1; }
.grammar-segment[data-role="S"] { --grammar-ink: #183f2a; --grammar-bg: #dff2d9; --grammar-line: #57945a; }
.grammar-segment[data-role="P"] { --grammar-ink: #512780; --grammar-bg: #efe4ff; --grammar-line: #9566c7; }
.grammar-segment[data-role="O"] { --grammar-ink: #783008; --grammar-bg: #ffead3; --grammar-line: #c1762f; }
.grammar-segment[data-role="C"] { --grammar-ink: #124e55; --grammar-bg: #d9f4f3; --grammar-line: #409499; }
.grammar-segment[data-role="K"] { --grammar-ink: #78304b; --grammar-bg: #fce4ec; --grammar-line: #c2678b; }
.grammar-segment[data-role="F"] { --grammar-ink: #3d4655; --grammar-bg: #ebedf2; --grammar-line: #81899c; }
.grammar-details {
  margin-top: .35rem;
  border-top: 1px solid var(--line);
  font-size: .875rem;
}
.grammar-details summary { width: fit-content; padding: .55rem 0; font-weight: 700; cursor: pointer; }
.grammar-details ul { display: grid; gap: .45rem; }
.grammar-details li { display: flex; flex-wrap: wrap; align-items: baseline; gap: .25rem .5rem; }
.segment-example { padding: .1rem .35rem; border-radius: .25rem; overflow-wrap: anywhere; }
.grammar-note { margin-top: .6rem; }
.compact { --japanese-phrase-size: 1.125rem; gap: .15rem; }
.compact .phrase-reading { gap: .15rem; }
.compact .phrase-translation { font-size: .9375rem; overflow-wrap: anywhere; }
.compact .grammar-details { border-top: 0; margin-top: 0; }
.compact .grammar-details summary { color: var(--muted); padding: .2rem 0; }
@media (min-width: 760px) {
  .compact { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 1rem; align-items: start; }
}
</style>
