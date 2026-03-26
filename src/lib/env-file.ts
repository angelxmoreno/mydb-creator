import { readFile, writeFile } from 'node:fs/promises';

const parseEnvValue = (rawValue: string): string => {
    const value = rawValue.trim();

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        return value.slice(1, -1);
    }

    return value;
};

const serializeEnvValue = (value: string): string => {
    if (/^[A-Za-z0-9_./:@%-]+$/u.test(value)) {
        return value;
    }

    return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n')}"`;
};

export const parseEnvFile = (contents: string): Partial<Record<string, string>> => {
    const parsed: Partial<Record<string, string>> = {};

    for (const rawLine of contents.split(/\r?\n/u)) {
        const line = rawLine.trim();

        if (!line || line.startsWith('#')) {
            continue;
        }

        const separatorIndex = line.indexOf('=');

        if (separatorIndex === -1) {
            continue;
        }

        const key = line.slice(0, separatorIndex).trim();
        const value = parseEnvValue(line.slice(separatorIndex + 1));

        if (key) {
            parsed[key] = value;
        }
    }

    return parsed;
};

export const upsertEnvFile = async (filePath: string, values: Record<string, string | number>): Promise<void> => {
    let existingContents = '';

    try {
        existingContents = await readFile(filePath, 'utf8');
    } catch (error) {
        if (!(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')) {
            throw error;
        }
    }

    const pendingEntries = new Map(Object.entries(values).map(([key, value]) => [key, String(value)]));
    const updatedLines = existingContents
        ? existingContents.split(/\r?\n/u).map((line) => {
              const separatorIndex = line.indexOf('=');

              if (separatorIndex === -1) {
                  return line;
              }

              const key = line.slice(0, separatorIndex).trim();
              const pendingValue = pendingEntries.get(key);

              if (pendingValue === undefined) {
                  return line;
              }

              pendingEntries.delete(key);

              return `${key}=${serializeEnvValue(pendingValue)}`;
          })
        : [];

    if (pendingEntries.size > 0 && updatedLines.length > 0 && updatedLines.at(-1)?.trim() !== '') {
        updatedLines.push('');
    }

    for (const [key, value] of pendingEntries) {
        updatedLines.push(`${key}=${serializeEnvValue(value)}`);
    }

    const nextContents = updatedLines.join('\n').replace(/\n*$/u, '\n');

    await writeFile(filePath, nextContents, 'utf8');
};
