const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync, readdirSync} = require('node:fs');
const {join} = require('node:path');
const model = require('./model.js');

test('every v3 example is a valid .bnitz file', () => {
  for (const name of readdirSync(join(__dirname, '../examples')).filter(name => name.endsWith('.bnitz'))) {
    const article = JSON.parse(readFileSync(join(__dirname, '../examples', name), 'utf8'));
    if (article.version === '3arxiv') continue;
    assert.doesNotThrow(() => model.validate(article), name);
  }
});
