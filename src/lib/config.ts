import { access, chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { type MySqlAdminConnectionConfig, parseMySqlAdminConnectionConfig } from './validation';

const MYDB_CONFIG_DIRECTORY_MODE = 0o700;
const MYDB_CONFIG_FILE_MODE = 0o600;

const parseEnvValue = (rawValue: string): string => {
    const value = rawValue.trim();

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        return value.slice(1, -1);
    }

    return value;
};

const parseEnvFile = (contents: string): Partial<Record<string, string>> => {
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

export const getMyDbConfigDirectoryPath = (): string => join(homedir(), '.mydb');

export const getMyDbConfigFilePath = (): string => join(getMyDbConfigDirectoryPath(), '.env');

export const myDbConfigFileExists = async (): Promise<boolean> => {
    try {
        await access(getMyDbConfigFilePath());

        return true;
    } catch {
        return false;
    }
};

export const loadMyDbConfig = async (): Promise<MySqlAdminConnectionConfig> => {
    const configPath = getMyDbConfigFilePath();

    try {
        const contents = await readFile(configPath, 'utf8');

        return parseMySqlAdminConnectionConfig(parseEnvFile(contents));
    } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
            throw new Error(`Missing config file at ${configPath}. Run "mydb init" first.`);
        }

        throw error;
    }
};

export type WritableMyDbConfig = {
    MYSQL_HOST: string;
    MYSQL_PORT: number;
    MYSQL_USER: string;
    MYSQL_PASSWORD: string;
};

export const writeMyDbConfig = async (config: WritableMyDbConfig): Promise<string> => {
    const directoryPath = getMyDbConfigDirectoryPath();
    const filePath = getMyDbConfigFilePath();
    const contents = [
        `MYSQL_HOST=${config.MYSQL_HOST}`,
        `MYSQL_PORT=${config.MYSQL_PORT}`,
        `MYSQL_USER=${config.MYSQL_USER}`,
        `MYSQL_PASSWORD=${config.MYSQL_PASSWORD}`,
        '',
    ].join('\n');

    await mkdir(directoryPath, { recursive: true });
    await chmod(directoryPath, MYDB_CONFIG_DIRECTORY_MODE);
    await writeFile(filePath, contents, { encoding: 'utf8', mode: MYDB_CONFIG_FILE_MODE });
    await chmod(filePath, MYDB_CONFIG_FILE_MODE);

    return filePath;
};
