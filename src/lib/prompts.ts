import { cancel, isCancel } from '@clack/prompts';
import type { z } from 'zod';

export const requirePromptValue = async (prompt: Promise<string | symbol>): Promise<string> => {
    const result = await prompt;

    if (isCancel(result)) {
        cancel('Cancelled');
        process.exit(0);
    }

    return result;
};

export const validateWithSchema =
    <T>(schema: z.ZodType<T>) =>
    (value: string | undefined): string | undefined => {
        const parsed = schema.safeParse(value);

        if (!parsed.success) {
            return parsed.error.issues[0]?.message ?? 'Invalid value';
        }
    };
