import { createHighlighterCore } from 'shiki/core';
import { createOnigurumaEngine } from 'shiki/engine/oniguruma';
import css from 'shiki/langs/css.mjs';
import html from 'shiki/langs/html.mjs';
import javascript from 'shiki/langs/javascript.mjs';
import json from 'shiki/langs/json.mjs';
import jsx from 'shiki/langs/jsx.mjs';
import powershell from 'shiki/langs/powershell.mjs';
import shellscript from 'shiki/langs/shellscript.mjs';
import sql from 'shiki/langs/sql.mjs';
import tsx from 'shiki/langs/tsx.mjs';
import typescript from 'shiki/langs/typescript.mjs';
import dark from 'shiki/themes/github-dark.mjs';
import light from 'shiki/themes/github-light-high-contrast.mjs';

// Keep the server trace limited to reviewed data. Never resolve a module from fence text.
function createHighlighter() {
  return createHighlighterCore({
    engine: createOnigurumaEngine(import('shiki/wasm')),
    langs: [javascript, typescript, jsx, tsx, html, css, json, shellscript, powershell, sql],
    themes: [light, dark],
  });
}

let highlighter: ReturnType<typeof createHighlighter> | undefined;

const languages = {
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  jsx: 'JSX',
  tsx: 'TSX',
  html: 'HTML',
  css: 'CSS',
  json: 'JSON',
  bash: 'Bash',
  powershell: 'PowerShell',
  sql: 'SQL',
  text: 'Text',
} as const;
const aliases: Record<string, string> = {
  js: 'javascript',
  ts: 'typescript',
  ps1: 'powershell',
  sh: 'bash',
  shell: 'bash',
  pwsh: 'powershell',
};
export async function highlight(code: string, language = 'text') {
  const key = language.toLowerCase();
  const candidate = Object.hasOwn(aliases, key) ? aliases[key] : key;
  const lang = Object.hasOwn(languages, candidate) ? (candidate as keyof typeof languages) : 'text';
  highlighter ??= createHighlighter();
  const { tokens } = (await highlighter).codeToTokens(code, {
    lang,
    themes: { light: 'github-light-high-contrast', dark: 'github-dark' },
  });
  return { tokens, label: languages[lang] };
}
