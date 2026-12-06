import type { Page } from '@playwright/test'

import { expect, test } from '@playwright/test'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

import { closeNav } from '../../../__helpers/e2e/toggleNav.js'
import { AdminUrlUtil } from '../../../__helpers/shared/adminUrlUtil.js'
import { initPayloadE2ENoConfig } from '../../../__helpers/shared/initPayloadE2ENoConfig.js'
import { initPage } from '../../../__setup/e2e/initPage.js'
import { TEST_TIMEOUT_LONG } from '../../../playwright.config.js'

/**
 * Screenshots for VisualCI: a set of admin screens from the `admin` test config, written as
 * PNGs to $VISUALCI_OUT (one file per screen). VisualCI compares them with the approved
 * screenshots from the default branch and shows the ones a pull request changes.
 *
 * Run against a production build: `pnpm test:e2e:prod:server:run admin__e2e__visualci`.
 * Skipped when VISUALCI_OUT isn't set.
 */
const filename = fileURLToPath(import.meta.url)
const currentFolder = path.dirname(filename)
const dirname = path.resolve(currentFolder, '../../')
const OUT = process.env.VISUALCI_OUT

// Covered with a flat box as well as hidden (see shoot()).
const MASK = [
  '.cell-id',
  '[class*="cell-createdAt"]',
  '[class*="cell-updatedAt"]',
  '.user-menu__avatar',
]

const LISTS = ['posts', 'fully-featured', 'localized', 'uploads', 'users', 'geo', 'array']
const CREATES = ['posts', 'fully-featured', 'localized']

test.describe('VisualCI screenshots', () => {
  test.describe.configure({ mode: 'serial' })
  test.skip(!OUT, 'VISUALCI_OUT is not set')
  let page: Page
  let serverURL: string

  test.beforeAll(async ({ browser }, testInfo) => {
    testInfo.setTimeout(TEST_TIMEOUT_LONG)
    ;({ serverURL } = await initPayloadE2ENoConfig({ dirname }))
    const context = await browser.newContext({ viewport: { height: 900, width: 1280 } })
    ;({ page } = await initPage({ context, serverURL }))
  })

  async function shoot(name: string) {
    await page.evaluate(() => document.fonts.ready)
    await page.addStyleTag({
      content: `*, *::before, *::after {
        animation: none !important;
        transition: none !important;
        caret-color: transparent !important;
        scroll-behavior: auto !important;
      }
      .collection-list .table table { table-layout: fixed; }
      /* IDs and timestamps differ on every run, and long IDs overflow their cell. */
      .cell-id, .cell-id *, [class*="cell-createdAt"] *, [class*="cell-updatedAt"] * {
        visibility: hidden !important;
      }`,
    })
    await page.waitForLoadState('networkidle').catch(() => {})
    fs.mkdirSync(OUT!, { recursive: true })
    await page.screenshot({
      animations: 'disabled',
      fullPage: true,
      mask: MASK.map((s) => page.locator(s)),
      maskColor: '#888888',
      path: path.join(OUT!, `${name}.png`),
    })
  }

  for (const slug of LISTS) {
    test(`list: ${slug}`, async () => {
      const url = new AdminUrlUtil(serverURL, slug)
      await page.goto(url.list)
      await closeNav(page)
      await expect(page.locator('.collection-list')).toBeVisible()
      await page
        .locator('.table, [class*="no-results"]')
        .first()
        .waitFor({ timeout: 20_000 })
        .catch(() => {})
      await shoot(`list/${slug}`)
    })
  }

  for (const slug of CREATES) {
    test(`create: ${slug}`, async () => {
      const url = new AdminUrlUtil(serverURL, slug)
      await page.goto(url.create)
      await closeNav(page)
      await expect(page.locator('.collection-edit').first()).toBeVisible()
      await shoot(`create/${slug}`)
    })
  }
})
