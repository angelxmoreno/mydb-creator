import { cancel, confirm, intro, isCancel, outro, password, text } from '@clack/prompts';
import type { Command } from 'commander';
import { z } from 'zod';

import { getMyDbConfigFilePath, myDbConfigFileExists, writeMyDbConfig } from '../lib/config';
import { requirePromptValue, validateWithSchema } from '../lib/prompts';
import { DEFAULT_MYSQL_ADMIN_HOST, DEFAULT_MYSQL_ADMIN_PORT } from '../lib/validation';

const nonEmptyStringSchema = z.string().trim().min(1);
const mysqlPortSchema = z.coerce.number().int().positive();

const runInitCommand = async () => {
    intro('mydb init');

    const configPath = getMyDbConfigFilePath();
    const exists = await myDbConfigFileExists();

    if (exists) {
        const shouldOverwrite = await confirm({
            message: `Overwrite existing config at ${configPath}?`,
            initialValue: false,
        });

        if (isCancel(shouldOverwrite) || !shouldOverwrite) {
            cancel('Cancelled');
            process.exit(0);
        }
    }

    const host = await requirePromptValue(
        text({
            message: 'MySQL host',
            defaultValue: DEFAULT_MYSQL_ADMIN_HOST,
            validate: validateWithSchema(nonEmptyStringSchema),
        })
    );

    const portValue = await requirePromptValue(
        text({
            message: 'MySQL port',
            defaultValue: String(DEFAULT_MYSQL_ADMIN_PORT),
            validate: validateWithSchema(mysqlPortSchema),
        })
    );

    const user = await requirePromptValue(
        text({
            message: 'MySQL admin username',
            defaultValue: 'root',
            validate: validateWithSchema(nonEmptyStringSchema),
        })
    );

    const dbPassword = await requirePromptValue(
        password({
            message: 'MySQL admin password',
            validate: validateWithSchema(nonEmptyStringSchema),
        })
    );

    const writtenPath = await writeMyDbConfig({
        MYSQL_HOST: host,
        MYSQL_PORT: mysqlPortSchema.parse(portValue),
        MYSQL_USER: user,
        MYSQL_PASSWORD: dbPassword,
    });

    outro(`Wrote config to ${writtenPath} with 0600 permissions.`);
};

export const registerInitCommand = (program: Command) => {
    program.command('init').description('Create ~/.mydb/.env for admin MySQL credentials').action(runInitCommand);
};
