import { expect, test, type Page } from '@playwright/test'

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

async function open(page: Page) {
  await page.goto('/')
  await expect(page.getByText('Server online')).toBeVisible()
  await button(page, 'Play').click()
}

async function submit(page: Page, name: string, pin: string, code?: string) {
  await button(page, code ? 'Join private room' : 'Create private room').click()
  await page.getByLabel('Display name').fill(name)
  if (code) await page.getByLabel('Room code').fill(code.toLowerCase())
  await page.getByLabel('Room PIN').fill(pin)
  await button(page, code ? 'Join room' : 'Create room').click()
}

test('keyboard menu, ambience, quality and motion preferences', async ({page}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Nightfall' })).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'How to play' })).toBeVisible()
  await page.keyboard.press('Escape')
  await button(page, 'Settings').click()
  await page.getByRole('switch', {name: 'Menu motion'}).click()
  await button(page, 'Low').click()
  await button(page, 'Mute').click()
  await page.reload()
  await button(page, 'Settings').click()
  await expect(button(page, 'Low')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('switch', {name: 'Menu motion'})).toHaveAttribute('aria-checked', 'false')
  await button(page, 'Unmute').click()
  await expect.poll(() => page.locator('audio').evaluate(a => (a as HTMLAudioElement).currentTime)).toBeGreaterThan(0)
  await button(page, 'Back').click()
  await button(page, 'Credits').click()
  await expect(page.getByText('Artwork & sound')).toBeVisible()
})

test('small screen and local input errors', async ({page}) => {
  await page.setViewportSize({width: 360, height: 740})
  await open(page)
  await submit(page, 'Guest', '', 'abc')
  await expect(page.getByRole('alert')).toContainText('8-character')
  await expect.poll(() => page.evaluate(() => document.body.scrollWidth)).toBe(360)
  await page.getByLabel('Room code').fill('AAAA2222')
  await button(page,'Join room').click()
  await expect(page.getByRole('alert')).toContainText('Room not found')
})

test('an interrupted socket rejoins and the new ticket survives a reload', async ({page}) => {
  // Record a real browser socket, then close it without sending a lobby leave.
  const socket = page.waitForEvent('websocket')
  await page.addInitScript(() => {
    window.WebSocket = class extends WebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols)
        window.addEventListener('disconnect-test', () => this.close(), {once: true})
      }
    }
  })
  await open(page)
  await submit(page, 'Talia', '')
  await socket
  const code = await page.getByTestId('code').innerText()
  await button(page, 'Ready').click()
  await expect(page.getByText(/1 of 1 ready/)).toBeVisible()
  const retry = page.waitForEvent('websocket')
  await page.evaluate(() => window.dispatchEvent(new Event('disconnect-test')))
  await retry
  await expect(page.getByText(/0 of 1 ready/)).toBeVisible()
  await expect(button(page, 'Ready')).toBeEnabled()
  await page.reload()
  await expect(page.getByTestId('code')).toHaveText(code)
  await expect(page.getByText('1 / 6')).toBeVisible()
  await button(page, 'Leave room').click()
})

test('two players can start together and return to the same room', async ({page: host, browser}) => {
  const guest = await browser.newPage()
  try {
    await Promise.all([open(host), open(guest)])
    await submit(host, 'Morgan', '')
    const code = await host.getByTestId('code').innerText()
    const start = button(host, 'Start match')
    await button(host, 'Ready').click()
    await expect(host.getByText(/At least 2 players required/)).toBeVisible()
    await expect(start).toBeDisabled()
    await submit(guest, 'Reese', '', code)
    await expect(host.getByText('2 / 6')).toBeVisible()
    await expect(start).toBeDisabled()
    await expect(button(guest, 'Start match')).toHaveCount(0)
    await button(guest, 'Ready').click()
    await start.click()
    await expect(host.getByText('You are the killer')).toBeVisible()
    await expect(guest.getByText('You are the survivor')).toBeVisible()
    await button(host, 'Back to lobby').click()
    for (const page of [host, guest]) {
      await expect(page.getByTestId('code')).toHaveText(code)
      await expect(page.getByText(/0 of 2 ready/)).toBeVisible()
    }
    await expect(start).toBeDisabled()
  } finally {
    await guest.close()
  }
})

test('a 3D duel loads both views, accepts actions and ends when the killer leaves', async ({page: host,browser})=>{
  test.setTimeout(110_000)
  const guest=await browser.newPage()
  const pages=[host,guest]
  const errors:string[]=[]
  try {
    for(const page of pages){
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',message=>{
        if(message.type()==='error'&&/shader|WebGLProgram/i.test(message.text()))errors.push(message.text())
      })
      await page.setViewportSize({width:800,height:540})
      await page.goto('/')
      test.skip(!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2')), 'WebGL 2 unavailable in this browser')
      await button(page,'Settings').click()
      await button(page,'Low').click()
      await button(page,'Back').click()
      await button(page,'Play').click()
    }
    await submit(host,'Jules','')
    const code=await host.getByTestId('code').innerText()
    await submit(guest,'Nora','',code)
    await expect.poll(()=>host.locator('.hunter-options img').evaluateAll(images=>
      images.filter(image=>(image as HTMLImageElement).naturalWidth>0).length)).toBe(4)
    await button(host,'The Riven').click()
    await expect(button(guest,'The Riven')).toHaveAttribute('aria-pressed','true')
    await Promise.all(pages.map(page=>button(page,'Ready').click()))
    await button(host,'Start match').click()
    await Promise.all(pages.map(page=>button(page,'Enter grounds').click()))
    for(const page of pages){
      await expect(page.getByTestId('hud')).toBeVisible({timeout:45_000})
      await expect(page.locator('.hud .veil')).toHaveCount(0,{timeout:15_000})
      await expect(page.locator('.surface canvas')).toBeVisible()
    }
    await expect(guest.locator('.clockface')).toContainText('Courtyard')
    await guest.keyboard.press('f')
    await expect(guest.locator('.equipment')).toContainText('Off')
    await guest.keyboard.down('Tab')
    await expect(guest.getByRole('img',{name:'Map of the sanatorium'})).toBeVisible()
    await guest.keyboard.up('Tab')
    await guest.keyboard.down('w')
    await expect(guest.locator('.clockface')).toContainText('Reception',{timeout:12000})
    await guest.keyboard.up('w')
    await guest.keyboard.press('Escape')
    const adaptive=guest.getByRole('switch',{name:'Adaptive resolution'})
    await expect(adaptive).toHaveAttribute('aria-checked','true')
    await adaptive.click()
    await button(guest,'High').click()
    await expect.poll(()=>guest.locator('.surface canvas').evaluate(c=>(c as HTMLCanvasElement).width)).toBe(800)
    await button(guest,'Resume').click()
    await expect(guest.getByTestId('hud')).toBeVisible()
    await host.locator('.surface').click({button:'right'})
    await expect(host.locator('.equipment')).toContainText(/Blood rush.*\ds/)
    await host.keyboard.press('Escape')
    await button(host,'Leave room').click()
    await expect(guest.getByRole('heading',{name:'Survivors win'})).toBeVisible()
    await expect(guest.getByText(/Victory · The Riven/)).toBeVisible()
    await button(guest,'Back to lobby').click()
    await expect(guest.getByTestId('code')).toHaveText(code)
    expect(errors).toEqual([])
  } finally {
    await guest.close()
  }
})

test('six pages share a PIN-protected room, roles and readiness, then transfer ownership', async ({browser}) => {
  // Each page has its own cookie jar, storage and network connection.
  const pages = await Promise.all(Array.from({length: 7}, () => browser.newPage()))
  const host = pages[0]!
  const second = pages[1]!
  const seventh = pages[6]!
  const party = pages.slice(0, 6)
  const failures: string[] = []
  try {
    for (const page of pages) page.on('pageerror', err => failures.push(err.message))
    await Promise.all(pages.map(open))
    await submit(host, 'Morgan', '7351')
    const invite = host.getByTestId('code')
    await expect(invite).toHaveText(/^[A-Z2-9]{8}$/)
    const code = await invite.innerText()
    await submit(second, 'Reese', '7777', code)
    await expect(second.getByRole('alert')).toContainText('Incorrect PIN')
    await second.getByLabel('Room PIN').fill('7351')
    await button(second,'Join room').click()
    await expect(host.getByText('2 / 6')).toBeVisible()
    await Promise.all(party.slice(2).map((page, i) => submit(page, 'Guest ' + i, '7351', code)))
    await Promise.all(party.map(async page => {
      await expect(page.getByText('6 / 6')).toBeVisible()
      await expect(page.locator('li.killer')).toHaveText(/Morgan/)
      await expect(page.getByText('survivor', {exact:true})).toHaveCount(5)
    }))
    await submit(seventh, 'Extra', '7351', code)
    await expect(seventh.getByRole('alert')).toContainText('room is full')
    await expect(second.getByRole('combobox')).toHaveCount(0)
    await host.getByRole('combobox').selectOption({label:'Reese'})
    await Promise.all(party.map(page => expect(page.locator('li.killer')).toHaveText(/Reese/)))
    await Promise.all(party.map(page => button(page, 'Ready').click()))
    await Promise.all(party.map(page => expect(page.getByText(/6 of 6 ready/)).toBeVisible()))
    await second.reload()
    await expect(second.getByTestId('code')).toHaveText(code)
    await expect(host.getByText(/5 of 6 ready/)).toBeVisible()
    await button(host, 'Leave room').click()
    await expect(second.getByRole('combobox')).toBeVisible()
    await expect(second.getByText('5 / 6')).toBeVisible()
    await button(second, 'Leave room').click()
    await expect(party[2]!.getByText('4 / 6')).toBeVisible()
    await expect(party[2]!.locator('li.killer')).toHaveCount(1)
    expect(failures).toEqual([])
  } finally {
    await Promise.all(pages.map(p => p.close()))
  }
})
