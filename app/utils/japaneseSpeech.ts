import { content } from '../data/content.ts'

const kanaByRomaji = new Map(content.filter(item => item.script === 'hiragana' && item.kind === 'letter')
  .map(({ answer, glyph }) => [answer, glyph] as const).reverse())

const spellingVariants: Record<string, string[]> = {
  'はじめまして': ['初めまして', '始めまして'],
  'よろしく': ['宜しく'],
  'お願いします': ['御願いします'],
  'お名前': ['御名前'],
  'ありがとう': ['有難う'],
  'ございます': ['御座います'],
  'ございました': ['御座いました'],
  'ください': ['下さい'],
  'みたい': ['見たい'],
}

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, kana => String.fromCharCode(kana.charCodeAt(0) - 0x60))
    .replace(/[^\p{L}\p{N}\p{M}]/gu, '')
}

function romanizedKana(romaji: string) {
  let reading = ''
  while (romaji.length) {
    if (/^([bcdfghjklmpqrstvwxyz])\1|^tch/.test(romaji)) {
      reading += 'っ'
      romaji = romaji.slice(1)
      continue
    }
    const syllable = [romaji.slice(0, 3), romaji.slice(0, 2), romaji[0]!].find(part => kanaByRomaji.has(part))
    if (!syllable) return ''
    reading += kanaByRomaji.get(syllable)
    romaji = romaji.slice(syllable.length)
  }
  return reading
}

export function createJapaneseSpeechMatcher(japanese: string, romaji: string, spacedJapanese?: string) {
  const expected = normalize(japanese)
  const reading = normalize(romaji)
  const japaneseWords = spacedJapanese?.split(' ') ?? []
  const romajiWords = romaji.trim().split(/\s+/)
  const variants = japaneseWords.length === romajiWords.length && normalize(japaneseWords.join('')) === expected
    ? japaneseWords.map((word, index) => {
      const written = normalize(word)
      return [...new Set([written, romanizedKana(normalize(romajiWords[index]!)), ...(spellingVariants[written] ?? [])])].filter(Boolean)
    })
    : []

  return (transcript: string) => {
    const heard = normalize(transcript)
    if (!heard) return false
    if (heard === expected || heard === reading) return true
    if (!variants.length) return false

    // Each word can be written as supplied or rendered phonetically by the recognizer.
    let offsets = new Set([0])
    for (const choices of variants) {
      const nextOffsets = new Set<number>()
      for (const offset of offsets) {
        for (const choice of choices) {
          if (heard.startsWith(choice, offset)) nextOffsets.add(offset + choice.length)
        }
      }
      if (!nextOffsets.size) return false
      offsets = nextOffsets
    }
    return offsets.has(heard.length)
  }
}
