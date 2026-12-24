const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

// Load the same TypeScript module as the renderer on Node 18+ without bundling Electron.
const source = fs.readFileSync(path.join(__dirname, '../src/renderer/src/selection-flow.ts'), 'utf8')
const exportsObject = {}
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText, { exports: exportsObject })
const { SelectionFlow } = exportsObject

function selected(flow, mode) {
  flow.start(mode)
  assert.equal(flow.beginSelection(), true)
  const token = flow.resolveSelection()
  assert.notEqual(token, null)
  return token
}

test('direct long screenshot begins immediately on completed selection', () => {
  const flow = new SelectionFlow()
  assert.equal(flow.acceptSelection(selected(flow, 'scroll')), 'start-scroll')
  assert.equal(flow.confirmSelected(), false)
})

test('normal F1 path still shows region/scroll choices', () => {
  const flow = new SelectionFlow()
  assert.equal(flow.acceptSelection(selected(flow, 'region')), 'show-actions')
  assert.equal(flow.confirmSelected(), true)
  assert.equal(flow.confirmSelected(), false)
})

test('duplicate clicks or resolution cannot start a second session', () => {
  const flow = new SelectionFlow()
  const token = selected(flow, 'scroll')
  assert.equal(flow.beginSelection(), false)
  assert.equal(flow.resolveSelection(), null)
  assert.equal(flow.acceptSelection(token), 'start-scroll')
  assert.equal(flow.acceptSelection(token), 'ignore')
  assert.equal(flow.beginSelection(), false)
})

test('Escape while window lookup is pending prevents late capture', () => {
  const flow = new SelectionFlow()
  const token = selected(flow, 'scroll')
  flow.cancel()
  assert.equal(flow.isResolving(token), false)
  assert.equal(flow.acceptSelection(token), 'ignore')
  assert.equal(flow.beginSelection(), false)
})

test('reopening overlay invalidates the previous async window lookup', () => {
  const flow = new SelectionFlow()
  const stale = selected(flow, 'scroll')
  const current = selected(flow, 'region')
  assert.equal(flow.acceptSelection(stale), 'ignore')
  assert.equal(flow.acceptSelection(current), 'show-actions')
})

test('normal capture allows reselecting a different region before confirming', () => {
  const flow = new SelectionFlow()
  assert.equal(flow.acceptSelection(selected(flow, 'region')), 'show-actions')
  assert.equal(flow.beginSelection(), true)
  assert.equal(flow.acceptSelection(flow.resolveSelection()), 'show-actions')
  assert.equal(flow.confirmSelected(), true)
})

test('cancel selected region blocks confirmation; new direct mode recovers', () => {
  const flow = new SelectionFlow()
  assert.equal(flow.acceptSelection(selected(flow, 'region')), 'show-actions')
  flow.cancel()
  assert.equal(flow.confirmSelected(), false)
  assert.equal(flow.acceptSelection(selected(flow, 'scroll')), 'start-scroll')
})
