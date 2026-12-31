// node scripts/update.test.mjs
import assert from 'node:assert/strict'
import { saneCount, parseShort, flagOf, cleanTitle } from './update.mjs'
assert.equal(parseShort('28.2M subscribers'), 28.2e6)
assert.equal(parseShort('25,020,227,416 views'), 25020227416)
assert.equal(saneCount(NaN, 5), 5)       // blocked page keeps the old number
assert.equal(saneCount(12, 58e6), 58e6)  // so does a nonsense one
assert.equal(saneCount(59e6, 58e6), 59e6)
assert.equal(flagOf('Ayubowan Kandy! 🇱🇰❤️'), 'LK')
assert.equal(flagOf('Physics'), null)
assert.equal(cleanTitle('Sri Lanka 🇱🇰 are so nice ❤️ #yzfamily'), 'Sri Lanka are so nice')
assert.equal(cleanTitle('10 ways #a'), '10 ways')
console.log('update tests pass')
