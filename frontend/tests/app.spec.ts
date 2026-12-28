import { test, expect } from '@playwright/test'

test('only main goes to approval for the selected deployment service', async ({ page }) => {
  await page.goto('/demo/check')
  await page.getByRole('combobox', { name: 'Service' }).selectOption('catalog')
  await page.getByRole('combobox', { name: 'Branch' }).selectOption('feature')
  await page.getByRole('button', { name: 'Check policy' }).click()
  await expect(page.getByRole('status')).toContainText('Denied')
  await page.getByRole('combobox', { name: 'Branch' }).selectOption('main')
  await page.getByRole('button', { name: 'Check policy' }).click()
  await page.getByRole('link', { name: 'Review request' }).click()
  await expect(page.getByRole('dialog')).toContainText('catalog')
  await expect(page.getByRole('dialog')).toContainText('main')
})

test('public playground runs WASM locally and updates the audit trail', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (req) => {
    if (/\/api\/|\/socket.io\//.test(req.url())) requests.push(req.url())
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'Explore demo' }).click()
  await expect(page.getByText('Demo data')).toBeVisible()
  await page.getByRole('button', { name: '7d' }).click()
  await expect(page.getByRole('button', { name: '7d' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: 'Test policy' }).click()
  for (const [tool, decision] of [
    ['read_repository', 'Allowed'],
    ['write_repository', 'Denied'],
    ['deploy_production', 'Needs approval'],
  ]) {
    await page.getByRole('button', { name: tool, exact: true }).click()
    await page.getByRole('button', { name: 'Check policy' }).click()
    await expect(page.getByRole('status')).toContainText(decision)
  }
  await page.getByRole('link', { name: 'Review request' }).click()
  await expect(page.getByRole('dialog')).toContainText('deploy_production')
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('approved')
  await page.getByRole('link', { name: 'Audit log' }).click()
  await page.getByLabel('Search tools').fill('deploy_production')
  await expect(page.locator('button.event-row')).toHaveCount(2)
  await page.locator('button.event-row').first().click()
  await expect(page.getByRole('dialog')).toContainText('Approved')
  expect(requests).toEqual([])
})
test('sample agent registration, suspension and blocking are isolated', async ({ page }) => {
  await page.goto('/demo/agents')
  await page.getByRole('button', { name: 'Register agent' }).click()
  await page.getByLabel('Agent name').fill('Reports bot')
  await page.getByLabel('Owner').fill('Ops')
  await page.getByText('Create agent').click()
  await page.getByText('Done', { exact: true }).click()
  await page.getByRole('link', { name: /Reports bot/ }).click()
  await page.getByText('Suspend agent').click()
  await page.getByRole('button', { name: 'Confirm suspension' }).click()
  await expect(page.getByText('Suspended', { exact: true })).toBeVisible()
  await page.getByText('Test policy').click()
  await page.getByRole('button', { name: 'read_repository' }).click()
  await page.getByText('Check policy').click()
  await expect(page.getByRole('status')).toContainText('Agent is suspended')
  await page.goto('/demo/agents')
  await expect(page.getByText('Docs Assistant')).toBeVisible()
  await expect(page.getByText('Reports bot')).toHaveCount(0)
})
test('mobile menu, dark theme and pagination', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/demo')
  await page.getByLabel('Toggle color theme').click()
  await expect(page.locator('html')).toHaveClass('dark')
  await page.getByLabel('Open navigation').click()
  await page.getByRole('dialog').getByRole('link', { name: 'Audit log' }).click()
  await page.getByLabel('Next page').click()
  await expect(page.getByText(/Page 2 of/)).toBeVisible()
  await page.getByLabel('Filter decision').selectOption('deny')
  await expect(page.getByText(/Page 1 of/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
})
test('expired sessions return to admin sign in and discard private data', async ({ page }) => {
  let expired = false
  await page.routeWebSocket('**/socket.io/**', (socket) => socket.close())
  await page.route('**/api/**', (r) => {
    if (expired) return r.fulfill({ status: 401, json: {} })
    const path = new URL(r.request().url()).pathname
    const json = path.endsWith('/me')
      ? { user: { name: 'Admin', email: 'owner@example.test' } }
      : path.endsWith('/agents')
        ? [
            {
              id: 'local',
              name: 'Private assistant',
              status: 'active',
              owner: 'team',
              role: 'reader',
            },
          ]
        : []
    return r.fulfill({ json })
  })
  await page.route('https://accounts.google.com/**', (r) => r.abort())
  await page.goto('/agents')
  await expect(page.getByText('Private assistant')).toBeVisible()
  expired = true
  await page.getByLabel('Refresh data').click()
  await expect(page.getByText('Admin sign in')).toBeVisible()
  await expect(page.getByText('Private assistant')).toHaveCount(0)
})
