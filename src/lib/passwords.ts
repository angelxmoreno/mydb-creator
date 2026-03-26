import passwordGenerator from 'generate-password';
import { z } from 'zod';

export const passwordOptionsSchema = z
    .object({
        length: z.number().int().min(12).max(128).default(16),
        numbers: z.boolean().default(true),
        symbols: z.union([z.boolean(), z.string().min(1)]).default(false),
        lowercase: z.boolean().default(true),
        uppercase: z.boolean().default(true),
        excludeSimilarCharacters: z.boolean().default(true),
        exclude: z.string().default(''),
        strict: z.boolean().default(true),
    })
    .refine((options) => options.numbers || Boolean(options.symbols) || options.lowercase || options.uppercase, {
        message: 'At least one character group must be enabled',
        path: ['lowercase'],
    });

export type PasswordOptions = z.infer<typeof passwordOptionsSchema>;

export const generatePassword = (rawOptions: Partial<PasswordOptions> = {}): string => {
    const options = passwordOptionsSchema.parse(rawOptions);

    return passwordGenerator.generate(options);
};
