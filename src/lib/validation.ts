import { z } from 'zod';

export const DEFAULT_MYSQL_ADMIN_HOST = '127.0.0.1';
export const DEFAULT_MYSQL_ADMIN_PORT = 3306;
export const DEFAULT_MYSQL_ADMIN_DATABASE = 'mysql';
export const DEFAULT_MYSQL_USER_HOST = 'localhost';
export const DEFAULT_MYSQL_CHARSET = 'utf8mb4';
export const DEFAULT_MYSQL_COLLATION = 'utf8mb4_0900_ai_ci';

export const MYSQL_IDENTIFIER_PATTERN = /^[A-Za-z0-9_]+$/;
export const MYSQL_HOST_PATTERN = /^(localhost|%|[A-Za-z0-9.%_:-]+)$/;

const mysqlIdentifierMessage = 'Must contain only letters, numbers, and underscores';

const mysqlHostMessage =
    'Must be localhost, %, or a simple host value containing only letters, numbers, dots, underscores, hyphens, percent, and colons';

const nonEmptyStringSchema = z.string().trim().min(1);

export const mysqlConnectionUrlSchema = nonEmptyStringSchema.refine((value) => {
    try {
        const url = new URL(value);

        return url.protocol === 'mysql:' || url.protocol === 'mysql2:';
    } catch {
        return false;
    }
}, 'MYSQL_URL must use the mysql:// or mysql2:// protocol');

export const mysqlDatabaseNameSchema = nonEmptyStringSchema.regex(MYSQL_IDENTIFIER_PATTERN, mysqlIdentifierMessage);

export const mysqlUsernameSchema = nonEmptyStringSchema.regex(MYSQL_IDENTIFIER_PATTERN, mysqlIdentifierMessage);

export const mysqlHostSchema = nonEmptyStringSchema.regex(MYSQL_HOST_PATTERN, mysqlHostMessage);

export const mysqlCharsetSchema = nonEmptyStringSchema.regex(MYSQL_IDENTIFIER_PATTERN, mysqlIdentifierMessage);

export const mysqlCollationSchema = nonEmptyStringSchema.regex(MYSQL_IDENTIFIER_PATTERN, mysqlIdentifierMessage);

export const mysqlPasswordSchema = z.string().min(1, 'Password must not be empty');

const mysqlAdminEnvSchema = z
    .object({
        MYSQL_URL: z.string().trim().min(1).optional(),
        MYSQL_HOST: z.string().trim().min(1).optional(),
        MYSQL_PORT: z.coerce.number().int().positive().optional(),
        MYSQL_USER: z.string().trim().min(1).optional(),
        MYSQL_PASSWORD: z.string().optional(),
        MYSQL_DATABASE: z.string().trim().min(1).optional(),
        MYSQL_SOCKET: z.string().trim().min(1).optional(),
    })
    .passthrough()
    .superRefine((env, context) => {
        if (env.MYSQL_URL) {
            const urlResult = mysqlConnectionUrlSchema.safeParse(env.MYSQL_URL);

            if (!urlResult.success) {
                context.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: urlResult.error.issues[0]?.message ?? 'MYSQL_URL is invalid',
                    path: ['MYSQL_URL'],
                });
            }

            return;
        }

        if (!env.MYSQL_USER) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'MYSQL_USER is required when MYSQL_URL is not provided',
                path: ['MYSQL_USER'],
            });
        }
    });

export const mysqlAccountSchema = z.object({
    user: mysqlUsernameSchema,
    host: mysqlHostSchema.default(DEFAULT_MYSQL_USER_HOST),
    password: mysqlPasswordSchema,
});

export const mysqlDatabaseCreateSchema = z.object({
    database: mysqlDatabaseNameSchema,
    charset: mysqlCharsetSchema.default(DEFAULT_MYSQL_CHARSET),
    collation: mysqlCollationSchema.default(DEFAULT_MYSQL_COLLATION),
});

export const mysqlGrantSchema = z.object({
    database: mysqlDatabaseNameSchema,
    user: mysqlUsernameSchema,
    host: mysqlHostSchema.default(DEFAULT_MYSQL_USER_HOST),
});

export const mysqlProvisionSchema = mysqlDatabaseCreateSchema
    .merge(mysqlAccountSchema.omit({ password: true }))
    .extend({
        password: mysqlPasswordSchema,
    });

export const mysqlProvisionResultSchema = z.object({
    database: mysqlDatabaseNameSchema,
    user: mysqlUsernameSchema,
    host: mysqlHostSchema,
    charset: mysqlCharsetSchema,
    collation: mysqlCollationSchema,
});

export type MySqlAdminConnectionConfig =
    | {
          url: string;
      }
    | {
          adapter: 'mysql';
          hostname: string;
          port: number;
          username: string;
          password: string;
          database: string;
          path?: string;
      };

export type MySqlAccount = z.infer<typeof mysqlAccountSchema>;
export type MySqlDatabaseCreateInput = z.infer<typeof mysqlDatabaseCreateSchema>;
export type MySqlGrantInput = z.infer<typeof mysqlGrantSchema>;
export type MySqlProvisionInput = z.infer<typeof mysqlProvisionSchema>;
export type MySqlProvisionResult = z.infer<typeof mysqlProvisionResultSchema>;

export const parseMySqlAdminConnectionConfig = (
    rawConfig: Partial<Record<string, string | undefined>>
): MySqlAdminConnectionConfig => {
    const parsedEnv = mysqlAdminEnvSchema.parse(rawConfig);

    if (parsedEnv.MYSQL_URL) {
        return {
            url: mysqlConnectionUrlSchema.parse(parsedEnv.MYSQL_URL),
        };
    }

    const username = parsedEnv.MYSQL_USER;

    if (!username) {
        throw new Error('MYSQL_USER is required when MYSQL_URL is not provided');
    }

    return {
        adapter: 'mysql',
        hostname: parsedEnv.MYSQL_HOST ?? DEFAULT_MYSQL_ADMIN_HOST,
        port: parsedEnv.MYSQL_PORT ?? DEFAULT_MYSQL_ADMIN_PORT,
        username,
        password: parsedEnv.MYSQL_PASSWORD ?? '',
        database: parsedEnv.MYSQL_DATABASE ?? DEFAULT_MYSQL_ADMIN_DATABASE,
        path: parsedEnv.MYSQL_SOCKET,
    };
};

export const parseMySqlAccount = (value: unknown): MySqlAccount => mysqlAccountSchema.parse(value);

export const parseMySqlDatabaseCreateInput = (value: unknown): MySqlDatabaseCreateInput =>
    mysqlDatabaseCreateSchema.parse(value);

export const parseMySqlGrantInput = (value: unknown): MySqlGrantInput => mysqlGrantSchema.parse(value);

export const parseMySqlProvisionInput = (value: unknown): MySqlProvisionInput => mysqlProvisionSchema.parse(value);

export const parseMySqlProvisionResult = (value: unknown): MySqlProvisionResult =>
    mysqlProvisionResultSchema.parse(value);

export const parseMySqlDatabaseName = (value: unknown): string => mysqlDatabaseNameSchema.parse(value);

export const parseMySqlUsername = (value: unknown): string => mysqlUsernameSchema.parse(value);

export const parseMySqlHost = (value: unknown): string => mysqlHostSchema.parse(value);

export const parseMySqlCharset = (value: unknown): string => mysqlCharsetSchema.parse(value);

export const parseMySqlCollation = (value: unknown): string => mysqlCollationSchema.parse(value);

export const parseMySqlPassword = (value: unknown): string => mysqlPasswordSchema.parse(value);
