import { Command, CommanderError } from 'commander';

import { registerInitCommand } from './commands/init';
import { registerProjectCommand } from './commands/project';

const program = new Command();

program
    .name('mydb')
    .description('Local CLI for creating MySQL databases and users')
    .showHelpAfterError()
    .showSuggestionAfterError();

registerProjectCommand(program);
registerInitCommand(program);

const hasUserArgs = Bun.argv.length > 2;

if (!hasUserArgs) {
    program.outputHelp();
} else {
    program.exitOverride();

    try {
        await program.parseAsync(Bun.argv);
    } catch (error) {
        const isExplicitHelp = error instanceof CommanderError && error.code === 'commander.helpDisplayed';

        if (!isExplicitHelp) {
            throw error;
        }
    }
}
