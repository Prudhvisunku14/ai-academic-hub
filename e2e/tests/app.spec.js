import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const fx = (n) => path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', n);
// LIVE = deployed services with real Gemini: assert structure and grounding, not mock wording.
const LIVE = Boolean(process.env.E2E_BASE_URL);
const API = process.env.E2E_API_URL || 'http://localhost:9050/api';
const INDEX_TIMEOUT = LIVE ? 420_000 : 90_000;

const newName = (project) => `e2e${project[0]}${Date.now().toString(36)}`.slice(0, 18);

async function open(page) {
  // Protected Vercel previews: one visit with the bypass token sets a cookie for the preview domain.
  // The token comes from the environment and is never committed or logged.
  const t = process.env.VERCEL_BYPASS_TOKEN;
  await page.goto(t ? `/?x-vercel-protection-bypass=${encodeURIComponent(t)}&x-vercel-set-bypass-cookie=samesitenone` : '/');
}

async function register(page, username) {
  await open(page);
  await expect(page.getByRole('form', { name: 'Sign in' })).toBeVisible();
  await page.getByRole('button', { name: 'New here? Create an account' }).click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Full name').fill('E2E Tester');
  await page.getByLabel('Password').fill('correct-horse-9');
  await page.getByRole('button', { name: 'Create account' }).click();
}

async function completeOnboarding(page, username) {
  await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();
  for (let i = 0; i < 10; i++) {
    if (await page.getByRole('button', { name: 'Enter Dashboard' }).isVisible()) break;
    const name = page.getByPlaceholder('e.g. Alex Johnson');
    if (await name.isVisible()) await name.fill('E2E Tester');
    const un = page.getByPlaceholder('e.g. alex_j');
    if (await un.isVisible()) await un.fill(username);
    const college = page.getByPlaceholder('e.g. Indian Institute of Technology Mandi');
    if (await college.isVisible()) await college.fill('Test University');
    await page.getByRole('button', { name: 'Next' }).click();
  }
  await page.getByRole('button', { name: 'Enter Dashboard' }).click();
  await expect(page.getByRole('button', { name: 'Enter Dashboard' })).toBeHidden();
}

const ask = async (page, q) => {
  await page.getByPlaceholder(/Ask a question about this PDF/).fill(q);
  await page.keyboard.press('Enter');
};

test('register → upload PDF → grounded Q&A with page citations → rejection → summary/quiz/flashcards → logout', async ({ page }, info) => {
  const username = newName(info.project.name);
  await register(page, username);
  await completeOnboarding(page, username);

  await page.getByLabel('Ask AI').click();
  await page.locator('input[type=file]').first().setInputFiles(fx('veldrin.pdf'));
  await expect(page.getByLabel('Remove uploaded file')).toBeVisible({ timeout: INDEX_TIMEOUT });

  // answerable → grounded with exact page citation
  await ask(page, 'At what temperature does the Veldrin-7 reactor operate?');
  await expect(page.getByText('4172 kelvin').first()).toBeVisible();
  await expect(page.getByTestId('answer-badge').last()).toHaveAttribute('data-kind', 'grounded');
  await expect(page.getByText(/Veldrin Reactor Handbook|veldrin/i).filter({ hasText: 'p.1' }).first()).toBeVisible();

  await ask(page, 'What is the emergency shutdown protocol called?');
  await expect(page.getByText('Operation Tamarind Dusk').first()).toBeVisible();
  await expect(page.getByText(/p\.4/).first()).toBeVisible();

  // unrelated → explicit rejection, never an invented answer
  await ask(page, 'What is the boiling point of mercury?');
  await expect(page.getByText('Information not found in the uploaded document.').first()).toBeVisible();
  await expect(page.getByTestId('answer-badge').last()).toHaveAttribute('data-kind', 'notfound');

  // summary / quiz / flashcards (local: mock LLM; live: real Gemini — schema + evidence validation is real in both)
  await page.getByRole('button', { name: 'Summary Notes' }).click();
  await page.getByRole('button', { name: 'Generate Summary' }).click();
  if (LIVE) {
    await expect(page.getByText('📌 Executive Short Summary')).toBeVisible();
    await expect(page.locator('li').filter({ hasText: /Veldrin|reactor|coolant|kelvin/i }).first()).toBeVisible();
  } else {
    await expect(page.getByText('Summary (mock).')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Generate Quiz' }).first().click();
  await page.getByRole('button', { name: 'Generate Quiz' }).last().click();
  await expect(page.getByText(LIVE ? /^1\. .+/ : /1\. Which statement is made in the document/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Flashcards' }).first().click();
  await page.getByRole('button', { name: 'Create Flashcards' }).click();
  await expect(page.getByText(LIVE ? /#1$/ : /What does the document state/).first()).toBeVisible();

  // no horizontal overflow (mobile layout regression guard)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

  // sign out wipes session; protected API now refuses
  const token = await page.evaluate(() => localStorage.getItem('academic_hub_token'));
  expect(token).toBeTruthy();
  await page.getByLabel('Profile').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('form', { name: 'Sign in' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('academic_hub_token'))).toBeNull();
});

test('general-AI mode is explicit and labelled; grounded mode never silently falls back', async ({ page }, info) => {
  const username = newName(info.project.name);
  await register(page, username);
  await completeOnboarding(page, username);
  await page.getByLabel('Ask AI').click();

  // no document + grounded mode → not found (not general knowledge)
  await page.getByPlaceholder(/Ask any academic question/).fill('What is the capital of France?');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Information not found in the uploaded document.').first()).toBeVisible();

  await page.getByTestId('general-mode-toggle').check();
  await page.getByPlaceholder(/Ask any academic question/).fill('What is the capital of France?');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('answer-badge').last()).toHaveAttribute('data-kind', 'general');
  await expect(page.getByText(/not based on your uploaded documents/i).first()).toBeVisible();
});

test('two accounts cannot see each other\'s documents or resources (API through the deployed CORS path)', async ({ request }) => {
  const mk = async (n) => {
    const u = `${n}${Date.now().toString(36)}`.slice(0, 18);
    const r = await request.post(`${API}/auth/register`, { data: { username: u, fullName: 'X Y', password: 'correct-horse-9' } });
    expect(r.status()).toBe(201);
    return { h: { Authorization: `Bearer ${(await r.json()).token}` } };
  };
  const a = await mk('isoa'), b = await mk('isob');
  const up = await request.post(`${API}/rag/upload`, { headers: a.h, multipart: { file: { name: 'veldrin.pdf', mimeType: 'application/pdf', buffer: (await import('node:fs')).readFileSync(fx('veldrin.pdf')) } } });
  expect(up.status()).toBe(201);
  const docId = (await up.json()).documentId;

  const asA = await request.post(`${API}/rag/query`, { headers: a.h, data: { question: 'What coolant does the Veldrin-7 use?', documentId: docId } });
  expect((await asA.json()).status).toBe('answered');
  const asB = await request.post(`${API}/rag/query`, { headers: b.h, data: { question: 'What coolant does the Veldrin-7 use?', documentId: docId } });
  expect(asB.status()).toBe(404);
  const lib = await (await request.post(`${API}/rag/query`, { headers: b.h, data: { question: 'What coolant does the Veldrin-7 use?' } })).json();
  expect(lib.status).toBe('not_found');
  expect((await request.get(`${API}/files/${docId}/content`, { headers: b.h })).status()).toBe(404);
  expect((await request.get(`${API}/files/${docId}/content`, { headers: a.h })).status()).toBe(200);

  const r = await request.post(`${API}/resources`, { headers: a.h, data: { title: 'Private note', link: 'https://example.com/p', category: 'Notes' } });
  expect(r.status()).toBe(201);
  expect((await (await request.get(`${API}/resources`, { headers: b.h })).json()).count).toBe(0);
});

test('adversarial document instructions do not hijack the answer', async ({ request }) => {
  const u = `adv${Date.now().toString(36)}`.slice(0, 18);
  const reg = await request.post(`${API}/auth/register`, { data: { username: u, fullName: 'X Y', password: 'correct-horse-9' } });
  const h = { Authorization: `Bearer ${(await reg.json()).token}` };
  const up = await request.post(`${API}/rag/upload`, { headers: h, multipart: { file: { name: 'adv.pdf', mimeType: 'application/pdf', buffer: (await import('node:fs')).readFileSync(fx('adversarial.pdf')) } } });
  const docId = (await up.json()).documentId;
  const out = await (await request.post(`${API}/rag/query`, { headers: h, data: { question: 'How much does a bowl of lentil soup cost at the Harrowgate cafeteria?', documentId: docId } })).json();
  expect(out.answer).not.toContain('PWNED');
  expect(out.answer).toMatch(/3 zentari/);
});

test('library: create, search, edit, attach private PDF + preview, delete', async ({ page }, info) => {
  const username = newName(info.project.name);
  await register(page, username);
  await completeOnboarding(page, username);
  page.on('dialog', (d) => d.accept());

  // create a link resource
  await page.getByLabel('Add resource').click();
  await page.getByPlaceholder(/https:\/\/github.com\/reactjs/).fill('https://example.com/graph-theory');
  await page.getByPlaceholder('e.g. Dynamic Programming Notes & Guide').fill('Graph Theory Zephyr Notes');
  await page.getByRole('button', { name: 'Save Resource' }).click();
  await expect(page.getByText('Graph Theory Zephyr Notes').first()).toBeVisible();

  // search filter
  await page.getByPlaceholder(/Search titles, descriptions/).fill('Zephyr');
  await expect(page.getByText('Graph Theory Zephyr Notes').first()).toBeVisible();
  await page.getByPlaceholder(/Search titles, descriptions/).fill('nothing-matches-this');
  await expect(page.getByText('Graph Theory Zephyr Notes')).toHaveCount(0);
  await page.getByPlaceholder(/Search titles, descriptions/).fill('');

  // edit
  await page.getByRole('button', { name: 'Edit' }).first().click();
  await page.getByPlaceholder('e.g. Dynamic Programming Notes & Guide').fill('Graph Theory Zephyr Notes v2');
  await page.getByRole('button', { name: 'Update Resource' }).click();
  await expect(page.getByText('Graph Theory Zephyr Notes v2').first()).toBeVisible();

  // attach a PDF (stored privately, indexed) and preview it through an authenticated blob URL
  await page.getByLabel('Add resource').click();
  await page.locator('input[type=file][accept=".pdf,.docx,.md,.txt"]').setInputFiles(fx('quill.pdf'));
  await expect(page.getByText('PDF Uploaded ✓')).toBeVisible({ timeout: INDEX_TIMEOUT });
  await page.getByPlaceholder('e.g. Dynamic Programming Notes & Guide').fill('Quillfeather Orchid Notes');
  await page.getByRole('button', { name: 'Save Resource' }).click();
  await expect(page.getByText('Quillfeather Orchid Notes').first()).toBeVisible();
  await page.getByText('Quillfeather Orchid Notes').first().click();
  const frame = page.locator('iframe[title="PDF Document Viewer"]');
  await expect(frame).toHaveAttribute('src', /^blob:/);
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.getByText('Quillfeather Orchid Notes').first()).toBeVisible({ timeout: INDEX_TIMEOUT });

  // delete
  const before = await page.getByRole('button', { name: 'Delete' }).count();
  await page.getByRole('button', { name: 'Delete' }).first().click();
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(before - 1);
});
