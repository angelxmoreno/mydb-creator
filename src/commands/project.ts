import { resolve } from 'node:path';

import { cancel, confirm, intro, isCancel, note, outro, spinner, text } from '@clack/prompts';
import type { Command } from 'commander';
import { tableize } from 'inflection';
import { z } from 'zod';

import { loadMyDbConfig } from '../lib/config';
import { upsertEnvFile } from '../lib/env-file';
import { closeMySqlAdminClient, connectMySqlAdminClient, provisionDatabaseAndUser } from '../lib/mysql';
import { generatePassword } from '../lib/passwords';
import { requirePromptValue, validateWithSchema } from '../lib/prompts';
import {
    DEFAULT_MYSQL_ADMIN_PORT,
    DEFAULT_MYSQL_CHARSET,
    DEFAULT_MYSQL_COLLATION,
    DEFAULT_MYSQL_USER_HOST,
    type MySqlAdminConnectionConfig,
    mysqlDatabaseNameSchema,
    mysqlPasswordSchema,
    mysqlProvisionResultSchema,
    mysqlUsernameSchema,
    parseMySqlProvisionInput,
} from '../lib/validation';

const projectCommandOptionsSchema = z.object({
    database: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1).optional(),
    password: z.string().min(1).optional(),
    host: z.string().trim().min(1).default(DEFAULT_MYSQL_USER_HOST),
    charset: z.string().trim().min(1).default(DEFAULT_MYSQL_CHARSET),
    collation: z.string().trim().min(1).default(DEFAULT_MYSQL_COLLATION),
    env: z.boolean().default(false),
});

type ProjectCommandOptions = z.infer<typeof projectCommandOptionsSchema>;

const toProjectSlug = (value: string): string =>
    tableize(value)
        .replaceAll(/[^a-z0-9]+/g, '_')
        .replaceAll(/^_+|_+$/g, '')
        .replaceAll(/_+/g, '_');

const getConfigHost = (config: MySqlAdminConnectionConfig): string => {
    if ('url' in config) {
        return new URL(config.url).hostname;
    }

    return config.hostname;
};

const getConfigPort = (config: MySqlAdminConnectionConfig): number => {
    if ('url' in config) {
        const port = new URL(config.url).port;

        return port ? Number(port) : DEFAULT_MYSQL_ADMIN_PORT;
    }

    return typeof config.port === 'string' ? Number(config.port) : config.port;
};

const resolveEnvHost = (config: MySqlAdminConnectionConfig, mysqlUserHost: string): string => {
    if (mysqlUserHost === '%') {
        return getConfigHost(config);
    }

    return mysqlUserHost;
};

const buildDatabaseUrl = (input: {
    user: string;
    password: string;
    host: string;
    port: number;
    database: string;
}): string =>
    `mysql://${encodeURIComponent(input.user)}:${encodeURIComponent(input.password)}@${input.host}:${input.port}/${encodeURIComponent(input.database)}`;

const resolveProvisionInput = async (projectName: string | undefined, rawOptions: ProjectCommandOptions) => {
    const options = projectCommandOptionsSchema.parse(rawOptions);
    const projectSlug = projectName ? toProjectSlug(projectName) : undefined;

    if (projectName && !projectSlug) {
        throw new Error('Project name must contain at least one letter or number');
    }

    const database =
        options.database ??
        projectSlug ??
        (await requirePromptValue(
            text({
                message: 'Database name',
                validate: validateWithSchema(mysqlDatabaseNameSchema),
            })
        ));

    const user =
        options.name ??
        projectSlug ??
        (await requirePromptValue(
            text({
                message: 'MySQL username',
                defaultValue: database,
                validate: validateWithSchema(mysqlUsernameSchema),
            })
        ));

    const password =
        options.password ??
        (projectSlug
            ? generatePassword()
            : await requirePromptValue(
                  text({
                      message: 'Password',
                      defaultValue: generatePassword(),
                      validate: validateWithSchema(mysqlPasswordSchema),
                  })
              ));

    return parseMySqlProvisionInput({
        database,
        user,
        password,
        host: options.host,
        charset: options.charset,
        collation: options.collation,
    });
};

const runProjectCommand = async (projectName: string | undefined, rawOptions: ProjectCommandOptions) => {
    intro('mydb project');
    const options = projectCommandOptionsSchema.parse(rawOptions);
    const provisionInput = await resolveProvisionInput(projectName, options);

    note(
        JSON.stringify(
            {
                projectName: projectName ?? null,
                database: provisionInput.database,
                name: provisionInput.user,
                password: provisionInput.password,
                host: provisionInput.host,
                charset: provisionInput.charset,
                collation: provisionInput.collation,
                envFile: options.env ? resolve(process.cwd(), '.env') : null,
            },
            null,
            2
        ),
        'Provision Plan'
    );

    const shouldContinue = await confirm({
        message: 'Create this database and user?',
        initialValue: true,
    });

    if (isCancel(shouldContinue) || !shouldContinue) {
        cancel('Cancelled');
        process.exit(0);
    }

    const mysqlSpinner = spinner();
    mysqlSpinner.start('Provisioning MySQL database and user');
    let sql: Awaited<ReturnType<typeof connectMySqlAdminClient>> | undefined;

    try {
        const config = await loadMyDbConfig();
        sql = await connectMySqlAdminClient(config);
        const result = mysqlProvisionResultSchema.parse(await provisionDatabaseAndUser(sql, provisionInput));
        let envFilePath: string | null = null;

        if (options.env) {
            envFilePath = resolve(process.cwd(), '.env');

            const connectionHost = resolveEnvHost(config, provisionInput.host);
            const connectionPort = getConfigPort(config);
            const databaseUrl = buildDatabaseUrl({
                user: result.user,
                password: provisionInput.password,
                host: connectionHost,
                port: connectionPort,
                database: result.database,
            });

            await upsertEnvFile(envFilePath, {
                DB_HOST: connectionHost,
                DB_PORT: connectionPort,
                DB_DATABASE: result.database,
                DB_USERNAME: result.user,
                DB_PASSWORD: provisionInput.password,
                DATABASE_URL: databaseUrl,
            });
        }

        mysqlSpinner.stop('Provisioned MySQL database and user');

        outro(
            JSON.stringify(
                {
                    ...result,
                    password: provisionInput.password,
                    envFile: envFilePath,
                },
                null,
                2
            )
        );
    } catch (error) {
        mysqlSpinner.error(error instanceof Error ? error.message : 'Failed to provision MySQL database and user');
        throw error;
    } finally {
        if (sql) {
            await closeMySqlAdminClient(sql);
        }
    }
};

export const registerProjectCommand = (program: Command) => {
    program
        .command('project')
        .description('Create a project database and app user')
        .argument('[projectName]', 'Project name used to derive database and username defaults')
        .option('--database <name>', 'Database name override')
        .option('--name <name>', 'MySQL username override')
        .option('--password <value>', 'Password to set for the MySQL user')
        .option('--host <host>', 'MySQL user host', DEFAULT_MYSQL_USER_HOST)
        .option('--charset <charset>', 'Database character set', DEFAULT_MYSQL_CHARSET)
        .option('--collation <collation>', 'Database collation', DEFAULT_MYSQL_COLLATION)
        .option('--env', 'Create or update .env with the generated credentials')
        .action(runProjectCommand);
};
