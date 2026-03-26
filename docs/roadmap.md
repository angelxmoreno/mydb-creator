# Roadmap

## Goal

Build a small, local-only Bun CLI for quickly creating MySQL databases, users, and passwords on your own machine.

This document is intentionally implementation-oriented, but it does not build the app for you. It gives you a recommended stack, project shape, and step-by-step path.

## Recommended Stack

### Runtime

- `bun`
- `typescript`

You already have these.

### CLI Runner

- `commander`

Why:

- Excellent subcommand support
- Strong help output
- Clear TypeScript usage
- Mature docs

Use it for commands like:

- `create`
- `db create`
- `user create`
- `grant`

### Prompting And CLI Output

- `@clack/prompts`

Why:

- Gives you interactive questions
- Also gives you intro/outro, status messages, and spinners
- Avoids needing a second "CLI writer" package for most of the app

Because of that, my recommendation is:

- Use `commander` for command parsing
- Use `@clack/prompts` for questions and user-facing terminal output
- Do not add another output library unless you later want extra custom coloring

### MySQL Access

- `Bun.SQL` built into Bun

Why:

- No extra MySQL driver dependency
- Bun officially supports MySQL through `Bun.SQL`
- Keeps the local tool smaller and simpler

If you decide you do not want Bun's built-in SQL API, the fallback choice is:

- `mysql2`

But I would start with `Bun.SQL` first.

### Validation

- `zod`

Use it from the start for:

- database names
- usernames
- host values
- password length rules

## Recommended Install

Install the core CLI packages:

```bash
bun add commander @clack/prompts zod
```

You do not need `dotenv` because Bun already loads `.env` files automatically.

## Recommended Approach

Use one admin-level MySQL connection for the CLI itself.

That connection should be able to:

- `CREATE DATABASE`
- `CREATE USER`
- `ALTER USER`
- `GRANT ... ON ...`

For local-only usage, store that admin connection in `.env.local`.

Recommended env shape:

```env
MYSQL_URL=mysql://root:your_root_password@127.0.0.1:3306/mysql
```

Or, if you prefer separate fields:

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your_root_password
MYSQL_DATABASE=mysql
```

Use a dedicated local admin account instead of `root` if you prefer. That is cleaner, but not required for a personal machine tool.

## CLI Scope

Keep v1 small. I recommend one primary command:

```bash
mydb create
```

That command should prompt for:

- database name
- app username
- password strategy:
  - generate one
  - enter one manually
- host for the MySQL user, default `localhost`

Then it should:

1. Create the database
2. Create or update the user
3. Grant privileges on that database
4. Print the result clearly

After that works, add explicit subcommands if you still want them:

- `mydb db create`
- `mydb user create`
- `mydb grant`

For a personal tool, one guided `create` command is the fastest path to usefulness.

## Behavior I Recommend

### Defaults

- default DB charset: `utf8mb4`
- default DB collation: `utf8mb4_0900_ai_ci`
- default user host: `localhost`
- default privilege set: `ALL PRIVILEGES` on the created database only

### Passwords

Generate passwords by default.

Use Bun's built-in crypto APIs instead of another dependency. For example, build a helper around:

- `crypto.getRandomValues(...)`

Do not use simple `Math.random()` password generation.

### Safety

Add a confirmation step before executing SQL unless the user passes a non-interactive flag later, such as:

```bash
mydb create --yes
```

Also add:

- identifier validation
- clear error messages when the DB or user already exists
- a `--dry-run` mode later if you want safer review before execution

## Suggested File Layout

```text
src/
  index.ts
  commands/
    create.ts
  lib/
    mysql.ts
    passwords.ts
    validation.ts
  types/
    env.d.ts
```

What each file should do:

- `src/index.ts`: wire up `commander`, global description, version, and command registration
- `src/commands/create.ts`: orchestrate the interactive flow and call `@clack/prompts` directly
- `src/lib/mysql.ts`: create the Bun SQL client and keep the MySQL-specific helpers in one place, including create DB, create user, alter user, and grant logic
- `src/lib/passwords.ts`: generate secure passwords
- `src/lib/validation.ts`: keep your Zod schemas and validation helpers for identifiers, options, and env values
- `src/types/env.d.ts`: type your Bun env vars

## Command Design

Start with this command:

```bash
mydb create [database]
```

Recommended rules:

- If `database` is missing, prompt for it
- If `--user` is missing, prompt for it
- If `--password` is missing, ask whether to generate one
- If `--host` is missing, default to `localhost`
- If `--yes` is not present, show a final confirmation summary

Recommended flags:

```text
--user <name>
--password <value>
--host <host>
--charset <charset>
--collation <collation>
--yes
```

This gives you both:

- interactive usage for daily work
- flags for repeatable scripted usage

## SQL Shape

Keep SQL explicit and boring.

Your workflow should roughly be:

1. Validate identifiers before using them in SQL
2. Create the database
3. Create the user if missing
4. Set the password
5. Grant privileges

Representative statements:

```sql
CREATE DATABASE `app_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
```

```sql
CREATE USER 'app_user'@'localhost' IDENTIFIED BY 'generated-password';
```

```sql
ALTER USER 'app_user'@'localhost' IDENTIFIED BY 'generated-password';
```

```sql
GRANT ALL PRIVILEGES ON `app_db`.* TO 'app_user'@'localhost';
```

Important:

- Parameterize values where possible
- For SQL identifiers like database names, validate and escape carefully because identifiers are not handled the same way as string values
- Do not accept arbitrary raw SQL from prompts

## Validation Rules

Keep the first version strict.

For example:

- database names: letters, numbers, underscore only
- usernames: letters, numbers, underscore only
- host: default to `localhost` unless you actually need `%` or remote hosts

A strict rule like this is reasonable for a personal dev tool:

```text
/^[A-Za-z0-9_]+$/
```

This avoids turning your personal helper into a SQL edge-case parser.

## Package Scripts

I recommend updating `package.json` scripts to look roughly like this:

```json
{
  "scripts": {
    "dev": "bun run src/index.ts",
    "check-types": "tsc --noEmit",
    "lint": "biome check .",
    "lint:fix": "biome check --write .",
    "check": "bun run check-types && bun run lint && bun run check-dups"
  }
}
```

For local execution during development:

```bash
bun run src/index.ts create
```

## Optional Local Binary

If you want fast local use, compile a standalone executable after the CLI works:

```bash
bun build ./src/index.ts --compile --outfile mydb
```

Then move or symlink it somewhere on your shell path, for example:

- `~/bin/mydb`

That is optional. Running it directly with Bun is fine for a personal tool.

## Implementation Order

### Phase 1

Get the core flow working:

1. Install `commander` and `@clack/prompts`
2. Use `src/index.ts` as the CLI entrypoint
3. Add a single `create` command
4. Prompt for missing values
5. Connect to MySQL with `Bun.SQL`
6. Execute create DB, create user, alter user, and grant steps
7. Print a final summary including generated password

### Phase 2

Make it safer:

1. Add strict identifier validation
2. Add confirmation step
3. Improve duplicate/existing resource handling
4. Add clearer exit codes and error messages

### Phase 3

Make it nicer:

1. Add `--yes`
2. Add `--host`, `--charset`, `--collation`
3. Add separate `db create` and `user create` subcommands if still useful
4. Add optional `--json` output if you ever want machine-readable output

## What Not To Add Yet

Skip these in v1:

- ORM
- migration framework
- config library beyond Bun env loading
- password manager integration
- remote secret storage
- support for every MySQL naming edge case

This tool should stay small and opinionated.

## Recommended Final Stack

For your use case, this is the stack I would actually build:

- `bun`
- `typescript`
- `commander`
- `@clack/prompts`
- `zod`
- built-in `Bun.SQL`

## References

- Bun runtime: https://bun.com/docs/runtime
- Bun env loading: https://bun.com/docs/runtime/env
- Bun SQL: https://bun.com/docs/runtime/sql
- Bun single-file executables: https://bun.com/docs/bundler/executables
- Commander: https://github.com/tj/commander.js
- Clack: https://github.com/bombshell-dev/clack
- Clack prompts package: https://www.npmjs.com/package/@clack/prompts
- MySQL2 docs, if you choose the fallback driver: https://sidorares.github.io/node-mysql2/docs
