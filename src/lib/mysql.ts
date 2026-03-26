import { SQL } from 'bun';
import * as SqlString from 'sqlstring';

import {
    type MySqlAccount,
    type MySqlAdminConnectionConfig,
    type MySqlDatabaseCreateInput,
    type MySqlGrantInput,
    type MySqlProvisionInput,
    type MySqlProvisionResult,
    parseMySqlAccount,
    parseMySqlDatabaseCreateInput,
    parseMySqlGrantInput,
    parseMySqlProvisionInput,
    parseMySqlProvisionResult,
} from './validation';

export type MySqlAdminClient = SQL;

export const createMySqlAdminClient = (config: MySqlAdminConnectionConfig): MySqlAdminClient => {
    if ('url' in config) {
        return new SQL(config.url);
    }

    return new SQL(config);
};

export const connectMySqlAdminClient = async (config: MySqlAdminConnectionConfig): Promise<MySqlAdminClient> => {
    const sql = createMySqlAdminClient(config);

    await sql.connect();

    return sql;
};

export const verifyMySqlAdminConnection = async (sql: MySqlAdminClient): Promise<void> => {
    await sql`SELECT 1`;
};

export const createDatabase = async (sql: MySqlAdminClient, rawInput: MySqlDatabaseCreateInput): Promise<void> => {
    const input = parseMySqlDatabaseCreateInput(rawInput);
    const statement = SqlString.format(
        `CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET ${input.charset} COLLATE ${input.collation}`,
        [input.database]
    );

    await sql.unsafe(statement);
};

export const createUserIfMissing = async (sql: MySqlAdminClient, rawInput: MySqlAccount): Promise<void> => {
    const input = parseMySqlAccount(rawInput);
    const statement = SqlString.format('CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?', [
        input.user,
        input.host,
        input.password,
    ]);

    await sql.unsafe(statement);
};

export const setUserPassword = async (sql: MySqlAdminClient, rawInput: MySqlAccount): Promise<void> => {
    const input = parseMySqlAccount(rawInput);
    const statement = SqlString.format('ALTER USER ?@? IDENTIFIED BY ?', [input.user, input.host, input.password]);

    await sql.unsafe(statement);
};

export const createOrUpdateUser = async (sql: MySqlAdminClient, rawInput: MySqlAccount): Promise<void> => {
    const input = parseMySqlAccount(rawInput);

    await createUserIfMissing(sql, input);
    await setUserPassword(sql, input);
};

export const grantAllPrivilegesOnDatabase = async (sql: MySqlAdminClient, rawInput: MySqlGrantInput): Promise<void> => {
    const input = parseMySqlGrantInput(rawInput);
    const statement = SqlString.format('GRANT ALL PRIVILEGES ON ??.* TO ?@?', [input.database, input.user, input.host]);

    await sql.unsafe(statement);
};

export const provisionDatabaseAndUser = async (
    sql: MySqlAdminClient,
    rawInput: MySqlProvisionInput
): Promise<MySqlProvisionResult> => {
    const input = parseMySqlProvisionInput(rawInput);

    await createDatabase(sql, input);
    await createOrUpdateUser(sql, input);
    await grantAllPrivilegesOnDatabase(sql, input);

    return parseMySqlProvisionResult({
        database: input.database,
        user: input.user,
        host: input.host,
        charset: input.charset,
        collation: input.collation,
    });
};

export const closeMySqlAdminClient = async (sql: MySqlAdminClient): Promise<void> => {
    await sql.close();
};
