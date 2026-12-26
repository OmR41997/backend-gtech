'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MODULES_DIR = path.resolve(process.cwd(), 'src', 'modules');
const MODULE_ENUM_PATH = path.resolve(
  process.cwd(),
  'src',
  'common',
  'enums',
  'module.enum.ts',
);
// Controllers that do not use RBAC permissionMatrix (e.g. @AuthenticatedOnly()).
const EXCLUDED_MODULES = new Set(['auth']);

function findControllerFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) {
    throw new Error(`Modules directory not found: ${dir}`);
  }

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findControllerFiles(fullPath));
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.controller.ts') &&
      !entry.name.endsWith('.spec.ts')
    ) {
      results.push(fullPath);
    }
  }

  return results;
}

function extractModuleName(filePath) {
  const source = fs.readFileSync(filePath, 'utf8');
  const match =
    /@Controller\(\s*(?:['"`]([^'"`]*)['"`]|\{\s*path\s*:\s*['"`]([^'"`]*)['"`][^}]*\})\s*\)/.exec(
      source,
    );

  const rawName = (match?.[1] ?? match?.[2] ?? '').trim();
  const normalized = rawName.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (normalized) {
    return normalized;
  }

  return path
    .basename(filePath, '.controller.ts')
    .trim()
    .toLowerCase();
}

function toEnumKey(moduleValue) {
  return moduleValue
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

function readExistingEnumEntries() {
  const entries = new Map();
  if (!fs.existsSync(MODULE_ENUM_PATH)) {
    return entries;
  }

  const content = fs.readFileSync(MODULE_ENUM_PATH, 'utf8');
  const entryRegex = /^\s*([A-Z0-9_]+)\s*=\s*['"`]([^'"`]+)['"`]\s*,?\s*$/gm;
  let match;
  while ((match = entryRegex.exec(content)) !== null) {
    entries.set(match[2], match[1]);
  }
  return entries;
}

function run() {
  const controllerFiles = findControllerFiles(MODULES_DIR);
  const discoveredValues = new Set();

  for (const filePath of controllerFiles) {
    const moduleName = extractModuleName(filePath);
    if (!moduleName || EXCLUDED_MODULES.has(moduleName)) {
      continue;
    }
    discoveredValues.add(moduleName);
  }

  const existingByValue = readExistingEnumEntries();
  const sortedValues = Array.from(discoveredValues).sort((a, b) =>
    a.localeCompare(b),
  );

  const usedKeys = new Set();
  const nextEntries = sortedValues.map((value) => {
    let key = existingByValue.get(value) ?? toEnumKey(value);
    if (!key || /^\d/.test(key)) {
      key = `MODULE_${key}`;
    }
    let uniqueKey = key;
    let suffix = 2;
    while (usedKeys.has(uniqueKey)) {
      uniqueKey = `${key}_${suffix}`;
      suffix += 1;
    }
    usedKeys.add(uniqueKey);
    return { key: uniqueKey, value };
  });

  const added = sortedValues.filter((value) => !existingByValue.has(value));
  const removed = Array.from(existingByValue.keys()).filter(
    (value) => !discoveredValues.has(value),
  );

  const lines = [
    'export enum ModuleEnum {',
    ...nextEntries.map(({ key, value }) => `  ${key} = '${value}',`),
    '}',
    '',
  ];
  const nextContent = lines.join('\n');
  const currentContent = fs.existsSync(MODULE_ENUM_PATH)
    ? fs.readFileSync(MODULE_ENUM_PATH, 'utf8')
    : '';

  if (nextContent === currentContent) {
    console.info(
      `ModuleEnum is already up to date (${nextEntries.length} modules: ${sortedValues.join(', ')}).`,
    );
    return;
  }

  fs.mkdirSync(path.dirname(MODULE_ENUM_PATH), { recursive: true });
  fs.writeFileSync(MODULE_ENUM_PATH, nextContent, 'utf8');

  console.info(
    `Updated ${path.relative(process.cwd(), MODULE_ENUM_PATH)} (${nextEntries.length} modules).`,
  );
  if (added.length > 0) {
    console.info(`Added: ${added.join(', ')}`);
  }
  if (removed.length > 0) {
    console.info(`Removed: ${removed.join(', ')}`);
  }
}

try {
  run();
} catch (error) {
  console.error(`fetch:module failed: ${error.message}`);
  process.exitCode = 1;
}
