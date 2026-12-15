import assert from 'node:assert/strict'
import test from 'node:test'
import { languages } from '../src/i18n.js'
import en from '../src/locales/en.json' with { type: 'json' }

const placeholders = (text) => (text.match(/\{\d+\}/g) || []).sort()

for (const language of Object.keys(languages)) {
  if (language === 'en') continue
  test(language + ' has matching message keys and placeholders', async () => {
    const { default: locale } = await import('../src/locales/' + language + '.json', {
      with: { type: 'json' },
    })
    assert.deepEqual(Object.keys(locale.messages).sort(), Object.keys(en.messages).sort())
    for (const [key, text] of Object.entries(locale.messages)) {
      assert.ok(text.trim(), key)
      assert.deepEqual(placeholders(text), placeholders(en.messages[key]), key)
    }
  })
}
