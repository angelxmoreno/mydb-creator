# mysql-dev-creator

Local Bun CLI for quickly creating MySQL databases, users, and passwords on your own machine.

## Install

```bash
bun install
```

## Commands

### Initialize Admin Credentials

Create `~/.mydb/.env` with the MySQL admin credentials the CLI will use when creating databases and users:

```bash
bun run src/index.ts init
```

The command writes:

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your_password
```

The config directory is created with `0700` permissions and the file with `0600` permissions.

### Create A Project Database And User

Use a project name to derive default values:

```bash
bun run src/index.ts project "My App"
```

That will derive a safe underscored name from the project name and use it as the default database and MySQL username. A password is generated automatically unless you override it.

You can override any generated value:

```bash
bun run src/index.ts project "My App" \
  --database my_app_db \
  --name my_app_user \
  --password supersecret
```

If you do not pass a project name, the CLI prompts for the values one at a time:

```bash
bun run src/index.ts project
```

In all cases, the CLI shows a final summary and asks for confirmation before it makes changes.

## Help

```bash
bun run src/index.ts --help
bun run src/index.ts init --help
bun run src/index.ts project --help
```

## Development

Run the CLI directly:

```bash
bun run src/index.ts
```

Build a standalone executable:

```bash
bun run compile
```

That produces:

```bash
dist/mydb
```

To install it for your user account, create a personal `~/bin` directory and symlink the compiled binary:

```bash
mkdir -p ~/bin
ln -sf /Users/amoreno/Projects/mysql-dev-creator/dist/mydb ~/bin/mydb
chmod +x ~/bin/mydb
```

If `~/bin` is not already on your `PATH`, add this to `~/.zshrc`:

```bash
export PATH="$HOME/bin:$PATH"
```

Then reload your shell:

```bash
source ~/.zshrc
```

After that you can run:

```bash
mydb --help
mydb init
mydb project "My App"
```

Run checks:

```bash
bun run check-types
bun run lint
```

## Notes

- This tool is intended for local use.
- The admin credentials in `~/.mydb/.env` are used only so the CLI can connect and run privileged MySQL statements like `CREATE DATABASE`, `CREATE USER`, `ALTER USER`, and `GRANT`.
- The CLI expects your admin account to be able to create databases and users.
