import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createJapaneseSpeechMatcher } from '../app/utils/japaneseSpeech.ts'

test('a speaking answer must match the complete target', () => {
  const matches = createJapaneseSpeechMatcher('映画が好きですか？', 'Eiga ga suki desu ka?', '映画 が 好き です か？')
  assert.equal(matches('映画 が 好き です か。'), true)
  assert.equal(matches('えいがが好きですか'), true)
  assert.equal(matches('エイガガスキデスカ'), true)
  assert.equal(matches('Eiga ga suki desu ka'), true)
  assert.equal(matches('映画が好きです'), false)
  assert.equal(matches('アニメが好きですか'), false)
  assert.equal(matches('はい、映画が好きですか'), false)
  assert.equal(matches(''), false)
})

test('recognizer spelling variants and kana readings are accepted without relaxing the spoken words', () => {
  const greeting = createJapaneseSpeechMatcher('はじめまして。', 'Hajimemashite.', 'はじめまして。')
  assert.equal(greeting('初めまして'), true)
  assert.equal(greeting('初めました'), false)
  const plan = createJapaneseSpeechMatcher('一緒にご飯を食べませんか？', 'Issho ni gohan o tabemasen ka?', '一緒 に ご飯 を 食べません か？')
  assert.equal(plan('いっしょにごはんをたべませんか'), true)
  assert.equal(plan('いっしょにごはんをたべますか'), false)
})
