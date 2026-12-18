import { fork } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createColors, getDefaultColors } from '../dist/index.js'
import { assert, expect, test } from 'vitest'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const FMT = {
  reset: ['\x1b[0m', '\x1b[0m'],
  bold: ['\x1b[1m', '\x1b[22m'],
  dim: ['\x1b[2m', '\x1b[22m'],
  italic: ['\x1b[3m', '\x1b[23m'],
  underline: ['\x1b[4m', '\x1b[24m'],
  inverse: ['\x1b[7m', '\x1b[27m'],
  hidden: ['\x1b[8m', '\x1b[28m'],
  strikethrough: ['\x1b[9m', '\x1b[29m'],
  black: ['\x1b[30m', '\x1b[39m'],
  red: ['\x1b[31m', '\x1b[39m'],
  green: ['\x1b[32m', '\x1b[39m'],
  yellow: ['\x1b[33m', '\x1b[39m'],
  blue: ['\x1b[34m', '\x1b[39m'],
  magenta: ['\x1b[35m', '\x1b[39m'],
  cyan: ['\x1b[36m', '\x1b[39m'],
  white: ['\x1b[37m', '\x1b[39m'],
  gray: ['\x1b[90m', '\x1b[39m'],
  bgBlack: ['\x1b[40m', '\x1b[49m'],
  bgRed: ['\x1b[41m', '\x1b[49m'],
  bgGreen: ['\x1b[42m', '\x1b[49m'],
  bgYellow: ['\x1b[43m', '\x1b[49m'],
  bgBlue: ['\x1b[44m', '\x1b[49m'],
  bgMagenta: ['\x1b[45m', '\x1b[49m'],
  bgCyan: ['\x1b[46m', '\x1b[49m'],
  bgWhite: ['\x1b[47m', '\x1b[49m'],
} as const

delete process.env.GITHUB_ACTIONS

const pc = createColors()

test('color matching', () => {
  for (let key in FMT) {
    const format = key as keyof typeof FMT
    assert.equal(
      pc[format]('string'),
      FMT[format][0] + 'string' + FMT[format][1]
    )
    console.log(pc[format]('testing: ' + format))
  }
})

test('format/color nesting', () => {
  assert.equal(
    pc.bold(`BOLD ${pc.red(`RED ${pc.dim('DIM')} RED`)} BOLD`),
    FMT.bold[0] +
      'BOLD ' +
      FMT.red[0] +
      'RED ' +
      FMT.dim[0] +
      'DIM' +
      FMT.dim[1] +
      FMT.bold[0] +
      ' RED' +
      FMT.red[1] +
      ' BOLD' +
      FMT.bold[1]
  )
})

test('proper wrapping', () => {
  assert.equal(
    pc.red(pc.bold('==TEST==')),
    FMT.red[0] + FMT.bold[0] + '==TEST==' + FMT.bold[1] + FMT.red[1]
  )
})

test('complex case of wrapping', () => {
  assert.equal(
    pc.bold(pc.yellow(pc.bgRed(pc.italic('==TEST==')))),
    FMT.bold[0] +
      FMT.yellow[0] +
      FMT.bgRed[0] +
      FMT.italic[0] +
      '==TEST==' +
      FMT.italic[1] +
      FMT.bgRed[1] +
      FMT.yellow[1] +
      FMT.bold[1]
  )

  assert.equal(
    pc.cyan(pc.bold(pc.underline('==TEST=='))),
    FMT.cyan[0] +
      FMT.bold[0] +
      FMT.underline[0] +
      '==TEST==' +
      FMT.underline[1] +
      FMT.bold[1] +
      FMT.cyan[1]
  )
})

test('close sequence replacement', () => {
  assert.equal(
    pc.red(`foo ${pc.yellow('bar')} baz`),
    FMT.red[0] +
      'foo ' +
      FMT.yellow[0] +
      'bar' +
      FMT.red[0] +
      ' baz' +
      FMT.red[1]
  )

  assert.equal(
    pc.bold(`foo ${pc.red(pc.dim('bar'))} baz`),
    FMT.bold[0] +
      'foo ' +
      FMT.red[0] +
      FMT.dim[0] +
      'bar' +
      FMT.dim[1] +
      FMT.bold[0] +
      FMT.red[1] +
      ' baz' +
      FMT.bold[1]
  )

  assert.equal(
    pc.yellow(`foo ${pc.red(pc.bold('red'))} bar ${pc.cyan('cyan')} baz`),
    FMT.yellow[0] +
      'foo ' +
      FMT.red[0] +
      FMT.bold[0] +
      'red' +
      FMT.bold[1] +
      FMT.yellow[0] +
      ' bar ' +
      FMT.cyan[0] +
      'cyan' +
      FMT.yellow[0] +
      ' baz' +
      FMT.yellow[1]
  )

  // bg*Bright (open.length === 6) wrapping empty standard bg* (close at index 5)
  assert.equal(
    pc.bgRedBright(pc.bgBlue('') + 'hello'),
    '\x1b[101m\x1b[44m\x1b[101mhello\x1b[49m'
  )
  assert.equal(
    pc.bgRedBright(pc.bgBlue('') + ' mid ' + pc.bgGreen('end')),
    '\x1b[101m\x1b[44m\x1b[101m mid \x1b[42mend\x1b[101m\x1b[49m'
  )

  // Close sequence appearing at index 0 (before open.length)
  assert.equal(
    pc.red(pc.red.close + 'hello'),
    FMT.red[0] + FMT.red[0] + 'hello' + FMT.red[1]
  )
  assert.equal(
    pc.bold(pc.dim.close + 'hello'),
    FMT.bold[0] + '\x1b[22m\x1b[1mhello' + FMT.bold[1]
  )
  assert.equal(
    pc.hex('#ff8800')(pc.red.close + 'hello'),
    '\x1b[38;2;255;136;0m\x1b[38;2;255;136;0mhello\x1b[39m'
  )
  assert.equal(
    pc.bgHex('#ff8800')(pc.bgBlue.close + 'hello'),
    '\x1b[48;2;255;136;0m\x1b[48;2;255;136;0mhello\x1b[49m'
  )
  assert.equal(
    pc.reset(pc.reset('a')),
    FMT.reset[0] + FMT.reset[0] + 'a' + FMT.reset[1] + FMT.reset[1]
  )
})

test('truecolor', () => {
  assert.equal(
    pc.rgb(255, 136, 0)('string'),
    '\x1b[38;2;255;136;0mstring\x1b[39m'
  )
  assert.equal(
    pc.bgRgb(255, 136, 0)('string'),
    '\x1b[48;2;255;136;0mstring\x1b[49m'
  )

  for (const hex of ['#ff8800', 'ff8800', '#f80', 'f80']) {
    assert.equal(pc.hex(hex)('string'), '\x1b[38;2;255;136;0mstring\x1b[39m')
    assert.equal(pc.bgHex(hex)('string'), '\x1b[48;2;255;136;0mstring\x1b[49m')
  }

  assert.equal(pc.hex('#000')('string'), '\x1b[38;2;0;0;0mstring\x1b[39m')
  assert.equal(
    pc.hex('#ffffff')('string'),
    '\x1b[38;2;255;255;255mstring\x1b[39m'
  )
})

test('truecolor wrapping and nesting', () => {
  const orange = pc.hex('#ff8800')

  assert.equal(
    orange(`foo ${pc.red('bar')} baz`),
    '\x1b[38;2;255;136;0m' +
      'foo ' +
      FMT.red[0] +
      'bar' +
      '\x1b[38;2;255;136;0m' +
      ' baz' +
      FMT.red[1]
  )

  assert.equal(
    pc.bold(orange('==TEST==')),
    FMT.bold[0] + '\x1b[38;2;255;136;0m' + '==TEST==' + FMT.red[1] + FMT.bold[1]
  )
})

test('truecolor is disabled with colors', () => {
  const disabled = getDefaultColors()

  assert.equal(disabled.rgb(255, 136, 0)('string'), 'string')
  assert.equal(disabled.bgRgb(255, 136, 0)('string'), 'string')
  assert.equal(disabled.hex('#ff8800')('string'), 'string')
  assert.equal(disabled.bgHex('#ff8800')('string'), 'string')
})

test('non-string input', () => {
  assert.equal(pc.red(), FMT.red[0] + 'undefined' + FMT.red[1])
  assert.equal(pc.red(undefined), FMT.red[0] + 'undefined' + FMT.red[1])
  assert.equal(pc.red(0), FMT.red[0] + '0' + FMT.red[1])
  assert.equal(pc.red(NaN), FMT.red[0] + 'NaN' + FMT.red[1])
  assert.equal(pc.red(null), FMT.red[0] + 'null' + FMT.red[1])
  assert.equal(pc.red(true), FMT.red[0] + 'true' + FMT.red[1])
  assert.equal(pc.red(false), FMT.red[0] + 'false' + FMT.red[1])
  assert.equal(pc.red(Infinity), FMT.red[0] + 'Infinity' + FMT.red[1])
})

test('no maximum call stack error', () => {
  process.env.FORCE_COLOR = '1'
  delete process.env.GITHUB_ACTIONS
  assert.isTrue(pc.isColorSupported)
  assert.exists(pc.blue(pc.blue('x').repeat(10000)))
  delete process.env.FORCE_COLOR
})

test('non-TTY does not enable colors', async () => {
  const proc = fork(resolve(__dirname, 'fixtures/child-process.mjs'), {
    stdio: 'pipe',
    env: { TERM: 'dumb' },
  })

  let data = ''
  proc.stdout!.on('data', (msg) => {
    data += msg
  })

  await new Promise((r) => proc.on('exit', r))

  expect(data).toMatchInlineSnapshot(`
    "Green
    Red
    { FORCE_TTY: undefined }
    "
  `)
})

test('non-chromium console does not enable colors', async () => {
  // the headless shell has no `chrome` global, so it stands in for a browser
  // whose console cannot render ANSI colors
  const browser = await chromium.launch()

  try {
    const page = await browser.newPage()

    const logs: string[] = []
    page.on('console', (msg) => logs.push(msg.text()))

    await page.route('https://tinyrainbow.test/**', (route) => {
      const { pathname } = new URL(route.request().url())

      if (pathname === '/') {
        return route.fulfill({
          contentType: 'text/html',
          body: '<script type="module" src="/browser-page.mjs"></script>',
        })
      }

      const file =
        pathname === '/index.js'
          ? resolve(__dirname, '../dist/index.js')
          : resolve(__dirname, 'fixtures', pathname.slice(1))

      return route.fulfill({
        contentType: 'text/javascript',
        body: readFileSync(file, 'utf8'),
      })
    })

    await page.goto('https://tinyrainbow.test/')
    await expect.poll(() => logs).toHaveLength(3)

    expect(logs.join('\n')).toMatchInlineSnapshot(`
      "Green
      Red
      { isColorSupported: false }"
    `)
  } finally {
    await browser.close()
  }
}, 30_000)

test('chromium console enables colors', async () => {
  // the headless shell has no `chrome` global, so the full browser is required
  const browser = await chromium.launch({ channel: 'chromium' })

  try {
    const page = await browser.newPage()

    const logs: string[] = []
    page.on('console', (msg) => logs.push(msg.text()))

    await page.route('https://tinyrainbow.test/**', (route) => {
      const { pathname } = new URL(route.request().url())

      if (pathname === '/') {
        return route.fulfill({
          contentType: 'text/html',
          body: '<script type="module" src="/browser-page.mjs"></script>',
        })
      }

      const file =
        pathname === '/index.js'
          ? resolve(__dirname, '../dist/index.js')
          : resolve(__dirname, 'fixtures', pathname.slice(1))

      return route.fulfill({
        contentType: 'text/javascript',
        body: readFileSync(file, 'utf8'),
      })
    })

    await page.goto('https://tinyrainbow.test/')
    await expect.poll(() => logs).toHaveLength(3)

    expect(logs.join('\n')).toMatchInlineSnapshot(`
      "[32mGreen[39m
      [31mRed[39m
      { isColorSupported: true }"
    `)
  } finally {
    await browser.close()
  }
}, 30_000)

test('FORCE_TTY enables colors', async () => {
  const proc = fork(resolve(__dirname, 'fixtures/child-process.mjs'), {
    stdio: 'pipe',
    env: { FORCE_TTY: 'true' },
  })

  let data = ''
  proc.stdout!.on('data', (msg) => {
    data += msg
  })

  await new Promise((r) => proc.on('exit', r))

  expect(data).toMatchInlineSnapshot(`
    "[32mGreen[39m
    [31mRed[39m
    { FORCE_TTY: 'true' }
    "
  `)
})
