import { cancel, confirm, intro, isCancel, note, outro, spinner, text } from '@clack/prompts';
import type { Command } from 'commander';
import { tableize } from 'inflection';
import { z } from 'zod';

import { loadMyDbConfig } from '../lib/config';
import { closeMySqlAdminClient, connectMySqlAdminClient, provisionDatabaseAndUser } from '../lib/mysql';
import { generatePassword } from '../lib/passwords';
import { requirePromptValue, validateWithSchema } from '../lib/prompts';
import {
    DEFAULT_MYSQL_CHARSET,
    DEFAULT_MYSQL_COLLATION,
    DEFAULT_MYSQL_USER_HOST,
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
});

type ProjectCommandOptions = z.infer<typeof projectCommandOptionsSchema>;

const toProjectSlug = (value: string): string =>
    tableize(value)
        .replaceAll(/[^a-z0-9]+/g, '_')
        .replaceAll(/^_+|_+$/g, '')
        .replaceAll(/_+/g, '_');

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
    const provisionInput = await resolveProvisionInput(projectName, rawOptions);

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

        mysqlSpinner.stop('Provisioned MySQL database and user');

        outro(
            JSON.stringify(
                {
                    ...result,
                    password: provisionInput.password,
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
        .action(runProjectCommand);
};
